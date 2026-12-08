import { graphemes, utf16ToGraphemeOffset } from '@/lib/typing-core/transcript';
import {
  MODE_INPUT_POLICIES,
  normalizeInputText,
  type InputIntent,
  type ModeInputPolicy,
  type ModeTargetId,
  type RejectionReason,
} from './intents';

export interface TypingInputSettings {
  modeId?: ModeTargetId;
  allowRepeat?: boolean;
  tabReleaseLock?: boolean;
  dedupeWindowMs?: number;
  strictQuotes?: boolean;
  /** When true (Signal Run word-buffer mode), allow native cursor/selection edits in <input> while still emitting intents & blocking repeat/paste. */
  wordBufferHost?: boolean;
  /** Return true when paused so character keys emit `rejected:'paused'`. */
  isPaused?: () => boolean;
  /** Return false when run is finished/unplayable so edits are ignored cleanly. */
  isPlayable?: () => boolean;
  /** Optional range-Aware hook for word-buffer modes (e.g. Signal Run selection replacement). */
  onSelectionReplace?: (range: { start: number; end: number; text: string; assisted: boolean; t: number }) => void;
  /** Called within 1 frame when focus leaves the player shell or tab becomes hidden. */
  onAutoPause?: (reason: 'blur' | 'hidden', t: number) => void;
  /** Return true if a blur target is inside the game container and should not auto-pause. */
  isBlurInsidePlayer?: (relatedTarget: EventTarget | null, t: number) => boolean;
  /** Injected monotonic clock for deterministic tests; defaults to performance.now(). */
  now?: () => number;
}

export interface InputLatencySample {
  intentAt: number;
  paintAt: number;
  deltaMs: number;
}

export interface InputDiagnosticsSnapshot {
  recentIntents: readonly InputIntent[];
  latencyP50Ms: number | null;
  latencyP95Ms: number | null;
  lastLatencyMs: number | null;
  fps: number;
  longTaskCount: number;
  lastLongTaskMs: number | null;
  capsLock: boolean;
  focused: boolean;
  totalEmitted: number;
  totalRejected: number;
}

const DEFAULT_DEDUPE_MS = 50; // (tune) §4.2 rule 4

function percentile(sorted: readonly number[], p: number): number | null {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

/**
 * Unified framework-free input controller (§4.1–§4.5).
 * Attaches to a single focusable host element (<textarea> or <input>) and
 * converts raw DOM keyboard, IME composition, soft-keyboard beforeinput/input,
 * clipboard, and focus/visibility signals into deterministic InputIntents.
 */
export class TypingInputController {
  private element: EventTarget | null = null;
  private cleanupFns: Array<() => void> = [];
  private readonly listeners = new Set<(intent: InputIntent) => void>();
  private readonly stateListeners = new Set<() => void>();
  private settings: TypingInputSettings;

  private composing = false;
  private compositionRange: { start: number; end: number } | null = null;
  private focusedState = false;
  private capsLockState = false;
  private lastRejectionState: { reason: RejectionReason; raw: string; t: number } | null = null;

  // Stage-specific echo deduplication (§4.2 rule 4) — never suppresses rapid double letters!
  private pendingKeydownEcho: { text: string; at: number } | null = null;
  private pendingCompositionEcho: { text: string; at: number } | null = null;
  private pendingBeforeInputEcho: { text: string; at: number } | null = null;
  private pendingBackspaceEchoAt = -Infinity;

  // Diagnostics for ?debug=input (§4.5)
  private readonly recentIntentsBuffer: InputIntent[] = [];
  private readonly latencySamples: number[] = [];
  private pendingPaintTimestamps: number[] = [];
  private paintRafId: number | null = null;
  private fpsValue = 60;
  private frameTimes: number[] = [];
  private longTasks = 0;
  private lastLongTask: number | null = null;
  private emittedCount = 0;
  private rejectedCount = 0;

  constructor(settings: TypingInputSettings = {}) {
    this.settings = { ...settings };
  }

  updateSettings(next: Partial<TypingInputSettings>): void {
    this.settings = { ...this.settings, ...next };
  }

  get policy(): ModeInputPolicy {
    return MODE_INPUT_POLICIES[this.settings.modeId ?? 'word-invaders'];
  }

  get focused(): boolean {
    return this.focusedState;
  }

  get capsLock(): boolean {
    return this.capsLockState;
  }

  get isComposing(): boolean {
    return this.composing;
  }

  get lastRejection(): { reason: RejectionReason; raw: string; t: number } | null {
    return this.lastRejectionState;
  }

  clearRejection(): void {
    if (this.lastRejectionState !== null) {
      this.lastRejectionState = null;
      this.notifyState();
    }
  }

  onIntent(listener: (intent: InputIntent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onStateChange(listener: () => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  private now(): number {
    return this.settings.now ? this.settings.now() : performance.now();
  }

  /**
   * Map DOM Event.timeStamp into monotonic performance.now() space (§4.2 rule 1).
   * Never uses Date.now().
   */
  private resolveTimestamp(eventTimeStamp?: number): number {
    const current = this.now();
    if (
      typeof eventTimeStamp === 'number' &&
      Number.isFinite(eventTimeStamp) &&
      eventTimeStamp > 0 &&
      Math.abs(current - eventTimeStamp) < 600_000
    ) {
      return eventTimeStamp;
    }
    return current;
  }

  private dedupeWindow(): number {
    return this.settings.dedupeWindowMs ?? DEFAULT_DEDUPE_MS;
  }

  private schedulePaintMeasurement(intentTime: number): void {
    this.pendingPaintTimestamps.push(intentTime);
    if (this.paintRafId !== null || typeof requestAnimationFrame !== 'function') return;
    this.paintRafId = requestAnimationFrame((frameNow) => {
      this.paintRafId = null;
      const paintAt = Number.isFinite(frameNow) ? frameNow : this.now();
      for (const started of this.pendingPaintTimestamps) {
        const delta = Math.max(0, paintAt - started);
        this.latencySamples.push(delta);
        if (this.latencySamples.length > 120) this.latencySamples.shift();
      }
      this.pendingPaintTimestamps = [];
      this.notifyState();
    });
  }

  /** Called by the rAF loop to feed frame timestamps for accurate FPS diagnostics. */
  recordAnimationFrame(nowMs = this.now()): void {
    this.frameTimes.push(nowMs);
    while (this.frameTimes.length > 1 && nowMs - this.frameTimes[0] > 1000) {
      this.frameTimes.shift();
    }
    if (this.frameTimes.length >= 2) {
      const span = nowMs - this.frameTimes[0];
      if (span > 0) {
        this.fpsValue = Math.round(((this.frameTimes.length - 1) * 1000) / span);
      }
    }
  }

  private emit(intent: InputIntent): void {
    if (intent.kind === 'rejected') {
      this.rejectedCount++;
      this.lastRejectionState = { reason: intent.reason, raw: intent.raw, t: intent.t };
      this.notifyState();
    } else {
      this.emittedCount++;
      if (
        intent.kind === 'char' &&
        this.lastRejectionState &&
        this.lastRejectionState.reason === 'paste'
      ) {
        this.lastRejectionState = null;
        this.notifyState();
      }
      if (intent.kind === 'char' || intent.kind === 'backspace' || intent.kind === 'commit') {
        this.schedulePaintMeasurement(intent.t);
      }
    }
    this.recentIntentsBuffer.push(intent);
    if (this.recentIntentsBuffer.length > 20) {
      this.recentIntentsBuffer.shift();
    }
    for (const listener of this.listeners) {
      listener(intent);
    }
  }

  private notifyState(): void {
    for (const listener of this.stateListeners) {
      listener();
    }
  }

  private updateCapsLock(event: KeyboardEvent): void {
    if (typeof event.getModifierState !== 'function') return;
    const next = event.getModifierState('CapsLock');
    if (next !== this.capsLockState) {
      this.capsLockState = next;
      this.notifyState();
    }
  }

  private readSelectionGraphemes(target: EventTarget | null): { start: number; end: number; value: string } | null {
    if (
      (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) ||
      (typeof HTMLTextAreaElement !== 'undefined' && target instanceof HTMLTextAreaElement) ||
      (target !== null && typeof target === 'object' && 'value' in target && typeof (target as { value: unknown }).value === 'string')
    ) {
      const textHost = target as { value?: string; selectionStart?: number | null; selectionEnd?: number | null };
      const val = textHost.value ?? '';
      const s = textHost.selectionStart ?? val.length;
      const e = textHost.selectionEnd ?? s;
      return {
        start: utf16ToGraphemeOffset(val, s),
        end: utf16ToGraphemeOffset(val, e),
        value: val,
      };
    }
    return null;
  }

  attach(element: EventTarget): () => void {
    this.detach();
    this.element = element;
    this.focusedState = typeof document !== 'undefined' && document.activeElement === element;

    const onKeyDown = (raw: Event) => {
      const event = raw as KeyboardEvent;
      const t = this.resolveTimestamp(event.timeStamp);
      this.updateCapsLock(event);

      // §4.2 rule 4: IME / dead-key composition in progress
      if (
        this.composing ||
        event.isComposing ||
        event.keyCode === 229 ||
        event.key === 'Dead' ||
        event.key === 'Process'
      ) {
        this.emit({ kind: 'rejected', reason: 'composing', raw: event.key || 'IME', t });
        return;
      }

      // §4.2 rule 8: Escape -> special:'pause'
      if (event.key === 'Escape') {
        event.preventDefault();
        this.emit({ kind: 'special', action: 'pause', t });
        return;
      }

      // Check paused state
      if (this.settings.isPaused?.()) {
        if (event.key.length === 1 || event.key === 'Backspace' || event.key === 'Enter') {
          event.preventDefault();
          this.emit({ kind: 'rejected', reason: 'paused', raw: event.key, t });
        }
        return;
      }

      if (this.settings.isPlayable && !this.settings.isPlayable()) {
        return;
      }

      // §4.2 rule 8: Tab is never trapped outside play; during play only if enabled
      if (event.key === 'Tab') {
        if (this.settings.tabReleaseLock && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
          event.preventDefault();
          this.emit({ kind: 'special', action: 'release-lock', t });
        }
        return;
      }

      // §4.2 rule 3: Key repeat
      if (event.repeat && !this.settings.allowRepeat) {
        if (event.key.length === 1 || event.key === 'Backspace' || event.key === 'Enter') {
          event.preventDefault();
        }
        this.emit({ kind: 'rejected', reason: 'repeat', raw: event.key, t });
        return;
      }

      // §4.2 rule 2: Shortcut check (AltGr allowed via getModifierState('AltGraph'))
      const altGraph = typeof event.getModifierState === 'function' && event.getModifierState('AltGraph');
      const hasShortcutModifier =
        (event.ctrlKey && !altGraph) ||
        event.metaKey ||
        (event.altKey && !altGraph);

      if (hasShortcutModifier) {
        if (event.key.length === 1) {
          this.emit({ kind: 'rejected', reason: 'shortcut', raw: event.key, t });
        }
        return;
      }

      // §4.2 rule 5: Enter / line breaks
      if (event.key === 'Enter') {
        if (this.policy.commitOnEnter) {
          event.preventDefault();
          this.emit({ kind: 'commit', t });
        } else if (this.policy.enterAction) {
          event.preventDefault();
          this.emit({ kind: 'special', action: this.policy.enterAction, t });
        } else {
          event.preventDefault();
        }
        return;
      }

      // §4.2 rule 6: Backspace
      if (event.key === 'Backspace') {
        if (!this.settings.wordBufferHost) {
          event.preventDefault();
        }
        this.pendingBackspaceEchoAt = t;
        const sel = this.readSelectionGraphemes(event.currentTarget);
        if (sel && sel.end > sel.start && this.settings.onSelectionReplace) {
          this.settings.onSelectionReplace({ start: sel.start, end: sel.end, text: '', assisted: false, t });
        } else if (sel && sel.start > 0 && this.settings.onSelectionReplace) {
          this.settings.onSelectionReplace({ start: sel.start - 1, end: sel.start, text: '', assisted: false, t });
        }
        this.emit({ kind: 'backspace', t });
        return;
      }

      // §4.2 rule 2: Single-character desktop keydown (grapheme length === 1, excluding Unidentified)
      if (event.key && event.key !== 'Unidentified') {
        const units = graphemes(normalizeInputText(event.key, this.settings.strictQuotes ?? false));
        if (units.length === 1 && event.key.length <= 2) {
          const ch = units[0];
          if (ch === ' ' && this.policy.commitOnSpace) {
            event.preventDefault();
            this.emit({ kind: 'commit', t });
            return;
          }
          if (!this.settings.wordBufferHost) {
            event.preventDefault();
          }
          this.pendingKeydownEcho = { text: ch, at: t };
          const sel = this.readSelectionGraphemes(event.currentTarget);
          if (sel && this.settings.onSelectionReplace) {
            this.settings.onSelectionReplace({ start: sel.start, end: sel.end, text: ch, assisted: false, t });
          }
          this.emit({
            kind: 'char',
            char: ch,
            code: event.code || null,
            t,
            source: 'key',
          });
        }
      }
    };

    const onKeyUp = (raw: Event) => {
      this.updateCapsLock(raw as KeyboardEvent);
    };

    const onCompositionStart = (raw: Event) => {
      this.composing = true;
      this.pendingCompositionEcho = null;
      this.pendingBeforeInputEcho = null;
      this.compositionRange = this.readSelectionGraphemes(raw.currentTarget);
    };

    const onCompositionUpdate = () => {
      this.composing = true;
    };

    const onCompositionEnd = (raw: Event) => {
      const event = raw as CompositionEvent;
      const t = this.resolveTimestamp(event.timeStamp);
      this.composing = false;
      const committed = normalizeInputText(event.data ?? '', this.settings.strictQuotes ?? false);
      const range = this.compositionRange;
      this.compositionRange = null;
      if (!committed) return;
      if (this.settings.isPaused?.()) {
        this.emit({ kind: 'rejected', reason: 'paused', raw: committed, t });
        return;
      }
      this.pendingCompositionEcho = { text: committed, at: t };
      if (range && this.settings.onSelectionReplace) {
        this.settings.onSelectionReplace({ start: range.start, end: range.end, text: committed, assisted: false, t });
      }
      for (const unit of graphemes(committed)) {
        this.emit({ kind: 'char', char: unit, code: null, t, source: 'ime' });
      }
    };

    const onBeforeInput = (raw: Event) => {
      const event = raw as InputEvent;
      const inputType = event.inputType ?? '';
      if (!inputType) return;
      const t = this.resolveTimestamp(event.timeStamp);

      // §4.2 rule 7: Paste / drop blocked at beforeinput
      if (inputType === 'insertFromPaste' || inputType === 'insertFromDrop') {
        event.preventDefault();
        this.emit({ kind: 'rejected', reason: 'paste', raw: event.data ?? '', t });
        return;
      }

      if (this.composing || event.isComposing) return;

      // §4.2 rule 5: Mobile soft-keyboard line breaks
      if (inputType === 'insertLineBreak' || inputType === 'insertParagraph') {
        event.preventDefault();
        if (this.settings.isPaused?.()) {
          this.emit({ kind: 'rejected', reason: 'paused', raw: '\n', t });
          return;
        }
        if (this.policy.commitOnEnter) {
          this.emit({ kind: 'commit', t });
        } else if (this.policy.enterAction) {
          this.emit({ kind: 'special', action: this.policy.enterAction, t });
        }
        return;
      }

      // §4.2 rule 6: Soft-keyboard / native backward deletion
      if (inputType === 'deleteContentBackward') {
        if (t - this.pendingBackspaceEchoAt <= this.dedupeWindow()) {
          if (!this.settings.wordBufferHost) event.preventDefault();
          this.pendingBackspaceEchoAt = -Infinity;
          return;
        }
        if (!this.settings.wordBufferHost) event.preventDefault();
        if (this.settings.isPaused?.()) {
          event.preventDefault();
          this.emit({ kind: 'rejected', reason: 'paused', raw: 'Backspace', t });
          return;
        }
        const sel = this.readSelectionGraphemes(event.currentTarget);
        if (sel && this.settings.onSelectionReplace) {
          const start = sel.end > sel.start ? sel.start : Math.max(0, sel.start - 1);
          this.settings.onSelectionReplace({ start, end: sel.end, text: '', assisted: false, t });
        }
        this.emit({ kind: 'backspace', t });
        return;
      }

      // §4.2 rule 4: Soft keyboard / replacement text insertion
      if (inputType === 'insertText' || inputType === 'insertReplacementText') {
        const text = normalizeInputText(event.data ?? '', this.settings.strictQuotes ?? false);
        if (
          this.pendingCompositionEcho &&
          this.pendingCompositionEcho.text === text &&
          t - this.pendingCompositionEcho.at <= this.dedupeWindow()
        ) {
          if (!this.settings.wordBufferHost) event.preventDefault();
          return;
        }
        if (
          this.pendingKeydownEcho &&
          this.pendingKeydownEcho.text === text &&
          t - this.pendingKeydownEcho.at <= this.dedupeWindow()
        ) {
          // Consume this keydown's beforeinput echo; arm input echo suppression for onInput.
          if (!this.settings.wordBufferHost) event.preventDefault();
          this.pendingKeydownEcho = null;
          this.pendingBeforeInputEcho = { text, at: t };
          return;
        }
        if (this.settings.isPaused?.()) {
          event.preventDefault();
          this.emit({ kind: 'rejected', reason: 'paused', raw: text, t });
          return;
        }
        if (!this.settings.wordBufferHost) event.preventDefault();
        this.pendingBeforeInputEcho = { text, at: t };
        const sel = this.readSelectionGraphemes(event.currentTarget);
        if (sel && this.settings.onSelectionReplace) {
          this.settings.onSelectionReplace({
            start: sel.start,
            end: sel.end,
            text,
            assisted: inputType === 'insertReplacementText',
            t,
          });
        }
        for (const unit of graphemes(text)) {
          this.emit({ kind: 'char', char: unit, code: null, t, source: 'soft' });
        }
      }
    };

    const onInput = (raw: Event) => {
      const event = raw as InputEvent;
      const inputType = event.inputType ?? '';
      const t = this.resolveTimestamp(event.timeStamp);

      if (inputType === 'insertFromPaste' || inputType === 'insertFromDrop') {
        this.emit({ kind: 'rejected', reason: 'paste', raw: event.data ?? '', t });
        return;
      }

      if (this.composing || event.isComposing || inputType === 'insertCompositionText') {
        return;
      }

      // Suppress trailing input echo after compositionend or handled beforeinput (§4.2 rule 4)
      const data = normalizeInputText(event.data ?? '', this.settings.strictQuotes ?? false);
      if (inputType === 'insertFromComposition') {
        this.pendingCompositionEcho = null;
        return;
      }
      if (
        this.pendingCompositionEcho &&
        this.pendingCompositionEcho.text === data &&
        t - this.pendingCompositionEcho.at <= this.dedupeWindow()
      ) {
        this.pendingCompositionEcho = null;
        return;
      }
      if (
        this.pendingBeforeInputEcho &&
        this.pendingBeforeInputEcho.text === data &&
        t - this.pendingBeforeInputEcho.at <= this.dedupeWindow()
      ) {
        this.pendingBeforeInputEcho = null;
        return;
      }
      if (
        this.pendingKeydownEcho &&
        this.pendingKeydownEcho.text === data &&
        t - this.pendingKeydownEcho.at <= this.dedupeWindow()
      ) {
        this.pendingKeydownEcho = null;
        return;
      }

      // Fallback for synthetic/Android input events that skipped keydown & beforeinput
      if ((inputType === 'insertText' || inputType === 'insertReplacementText') && data) {
        if (this.settings.isPaused?.()) {
          this.emit({ kind: 'rejected', reason: 'paused', raw: data, t });
          return;
        }
        for (const unit of graphemes(data)) {
          this.emit({ kind: 'char', char: unit, code: null, t, source: 'soft' });
        }
      }
    };

    const onPaste = (raw: Event) => {
      const event = raw as ClipboardEvent;
      event.preventDefault();
      const t = this.resolveTimestamp(event.timeStamp);
      const pasted = event.clipboardData?.getData('text') ?? '';
      this.emit({ kind: 'rejected', reason: 'paste', raw: pasted.slice(0, 32), t });
    };

    const onDrop = (raw: Event) => {
      const event = raw as DragEvent;
      event.preventDefault();
      const t = this.resolveTimestamp(event.timeStamp);
      const dropped = event.dataTransfer?.getData('text') ?? '';
      this.emit({ kind: 'rejected', reason: 'paste', raw: dropped.slice(0, 32), t });
    };

    const onFocus = () => {
      if (!this.focusedState) {
        this.focusedState = true;
        this.notifyState();
      }
    };

    const onBlur = (raw: Event) => {
      const event = raw as FocusEvent;
      const t = this.resolveTimestamp(event.timeStamp);
      this.composing = false;
      this.compositionRange = null;
      this.pendingKeydownEcho = null;
      this.pendingCompositionEcho = null;
      this.pendingBeforeInputEcho = null;
      this.pendingBackspaceEchoAt = -Infinity;
      this.focusedState = false;
      this.notifyState();
      const inside = this.settings.isBlurInsidePlayer?.(event.relatedTarget, t) ?? false;
      if (!inside && (!this.settings.isPlayable || this.settings.isPlayable())) {
        // §4.2 rule 9: Auto-pause within one frame on focus loss
        this.settings.onAutoPause?.('blur', t);
      }
    };

    element.addEventListener('keydown', onKeyDown);
    element.addEventListener('keyup', onKeyUp);
    element.addEventListener('compositionstart', onCompositionStart);
    element.addEventListener('compositionupdate', onCompositionUpdate);
    element.addEventListener('compositionend', onCompositionEnd);
    element.addEventListener('beforeinput', onBeforeInput);
    element.addEventListener('input', onInput);
    element.addEventListener('paste', onPaste);
    element.addEventListener('drop', onDrop);
    element.addEventListener('focus', onFocus);
    element.addEventListener('blur', onBlur);

    this.cleanupFns.push(() => {
      element.removeEventListener('keydown', onKeyDown);
      element.removeEventListener('keyup', onKeyUp);
      element.removeEventListener('compositionstart', onCompositionStart);
      element.removeEventListener('compositionupdate', onCompositionUpdate);
      element.removeEventListener('compositionend', onCompositionEnd);
      element.removeEventListener('beforeinput', onBeforeInput);
      element.removeEventListener('input', onInput);
      element.removeEventListener('paste', onPaste);
      element.removeEventListener('drop', onDrop);
      element.removeEventListener('focus', onFocus);
      element.removeEventListener('blur', onBlur);
    });

    if (typeof document !== 'undefined') {
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') {
          this.settings.onAutoPause?.('hidden', this.now());
        }
      };
      document.addEventListener('visibilitychange', onVisibility);
      this.cleanupFns.push(() => document.removeEventListener('visibilitychange', onVisibility));
    }

    if (typeof PerformanceObserver === 'function') {
      try {
        const supported = PerformanceObserver.supportedEntryTypes ?? [];
        if (supported.includes('longtask')) {
          const observer = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              this.longTasks++;
              this.lastLongTask = Math.round(entry.duration * 10) / 10;
            }
            this.notifyState();
          });
          observer.observe({ type: 'longtask', buffered: false });
          this.cleanupFns.push(() => observer.disconnect());
        }
      } catch {
        // Long-task observer is optional where unsupported.
      }
    }

    return () => this.detach();
  }

  detach(): void {
    for (const stop of this.cleanupFns) stop();
    this.cleanupFns = [];
    if (this.paintRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.paintRafId);
      this.paintRafId = null;
    }
    this.element = null;
  }

  diagnostics(): InputDiagnosticsSnapshot {
    const sorted = [...this.latencySamples].sort((a, b) => a - b);
    return {
      recentIntents: [...this.recentIntentsBuffer],
      latencyP50Ms: percentile(sorted, 50),
      latencyP95Ms: percentile(sorted, 95),
      lastLatencyMs: this.latencySamples.length ? this.latencySamples[this.latencySamples.length - 1] : null,
      fps: this.fpsValue,
      longTaskCount: this.longTasks,
      lastLongTaskMs: this.lastLongTask,
      capsLock: this.capsLockState,
      focused: this.focusedState,
      totalEmitted: this.emittedCount,
      totalRejected: this.rejectedCount,
    };
  }
}
