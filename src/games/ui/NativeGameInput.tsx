import { useEffect, useRef } from 'react';
import type { ArcadeMachine } from '../engine/arcade-machine';
import { gameBlurLeavesPlayer } from './native-game-guards';
import {
  LazyInputDebugOverlay,
  useTypingInput,
  type GameLayoutId,
  type TypingInputController,
} from '../input';

export interface NativeGameInputProps {
  machine: ArcadeMachine;
  bridgeDraft: string;
  refresh: () => void;
  onCorrect: (correct: boolean, code?: string | null, char?: string) => void;
  onPause: () => void;
  allowRepeat?: boolean;
  tabReleaseLock?: boolean;
  layoutOverride?: GameLayoutId | null;
  onControllerReady?: (controller: TypingInputController) => void;
}

export function NativeGameInput({
  machine,
  bridgeDraft,
  refresh,
  onCorrect,
  onPause,
  allowRepeat = false,
  tabReleaseLock = false,
  layoutOverride = null,
  onControllerReady,
}: NativeGameInputProps) {
  const input = useRef<HTMLTextAreaElement>(null);
  const internalPointerUntil = useRef(0);

  const {
    controller,
    capsLock,
    layoutLabel,
    setLayoutId,
    lastRejection,
  } = useTypingInput(input, {
    modeId: machine.options.gameId,
    initialLayout: machine.options.keyboardLayout,
    allowRepeat,
    tabReleaseLock,
    strictQuotes: !!machine.options.strictQuotes,
    isPaused: () => machine.phase === 'paused',
    isPlayable: () => machine.phase === 'playing',
    isBlurInsidePlayer: (relatedTarget, t) =>
      !gameBlurLeavesPlayer(
        relatedTarget instanceof HTMLElement ? !!relatedTarget.closest('.arcade-player') : null,
        internalPointerUntil.current,
        t,
      ),
    onAutoPause: () => onPause(),
    onIntent: (intent) => {
      if (intent.kind === 'rejected') return;
      machine.enqueueIntent(intent);
      const feedback = machine.flushIntents();
      if (feedback !== null) {
        onCorrect(
          feedback,
          intent.kind === 'char' ? intent.code : null,
          intent.kind === 'char' ? intent.char : undefined,
        );
      }
      if (input.current && input.current.value !== machine.bridge.draft) {
        input.current.value = machine.bridge.draft;
      }
      refresh();
    },
  });

  useEffect(() => {
    onControllerReady?.(controller);
  }, [controller, onControllerReady]);

  useEffect(() => {
    if (layoutOverride) setLayoutId(layoutOverride);
  }, [layoutOverride, setLayoutId]);

  useEffect(() => {
    const element = input.current;
    if (!element) return;
    if (!machine.options.mobile) element.focus({ preventScroll: true });
    const pointer = (event: PointerEvent) => {
      internalPointerUntil.current =
        event.target instanceof Element && event.target.closest('.arcade-player')
          ? performance.now() + 500
          : 0;
    };
    document.addEventListener('pointerdown', pointer, true);
    return () => document.removeEventListener('pointerdown', pointer, true);
  }, [machine]);

  useEffect(() => {
    if (controller.isComposing) return;
    if (input.current && input.current.value !== bridgeDraft) {
      input.current.value = bridgeDraft;
    }
  }, [bridgeDraft, controller]);

  const warning =
    lastRejection?.reason === 'paste'
      ? 'Paste and drop are disabled. Type the target with your keyboard.'
      : capsLock && machine.options.caseSensitive
        ? 'Caps Lock is on. Case-sensitive mode is active.'
        : capsLock
          ? 'Caps Lock is on (matching is case-insensitive by default).'
          : '';

  return (
    <div className="arcade-input-shell">
      <label htmlFor="arcade-native-input">Type a target word</label>
      <div className="arcade-input-row">
        <textarea
          ref={input}
          id="arcade-native-input"
          aria-label="Arcade typing input"
          aria-describedby="arcade-input-help arcade-input-warning"
          aria-invalid={machine.incorrectKey || undefined}
          data-locked={machine.lockedId !== null ? 'true' : 'false'}
          placeholder={
            machine.phase === 'paused'
              ? 'Paused — resume to keep typing…'
              : machine.canUpgrade
                ? 'Between waves: press 1, 2 or 3 to build, or type ready…'
                : 'Type a target word…'
          }
          enterKeyHint="next"
          rows={1}
          defaultValue={bridgeDraft}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={256}
          disabled={machine.phase !== 'playing'}
        />
        <button
          type="button"
          className="arcade-input-focus"
          aria-label="Focus typing / open mobile keyboard"
          title="Focus typing / open mobile keyboard"
          onClick={() => input.current?.focus({ preventScroll: true })}
          disabled={machine.phase !== 'playing'}
        >
          <svg
            viewBox="0 0 24 24"
            width="21"
            height="21"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <rect x="2" y="5" width="20" height="14" rx="3" />
            <path d="M5 9h2m3 0h2m3 0h2m2 0h1M5 12h2m3 0h2m3 0h2M7 16h10" />
          </svg>
        </button>
      </div>
      <p id="arcade-input-help">
        {machine.options.gameId === 'word-invaders'
          ? 'No Space needed · Enter fires EMP · Backspace unlocks · Esc pauses'
          : machine.options.gameId === 'key-tower'
            ? 'No Space needed · Press 1, 2 or 3 between waves to build · Esc pauses'
            : 'No Space needed · Backspace edits/unlocks · Esc pauses'}
      </p>
      <p id="arcade-input-warning" role="status">
        {warning}
      </p>
      <LazyInputDebugOverlay controller={controller} layoutLabel={layoutLabel} />
    </div>
  );
}
