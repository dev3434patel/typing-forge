import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import { calmKeys } from '@/lib/calm-keys';
import { backspace, committedText, displayText, emptyState, press, type EngineState } from '@/domain/indic/engine';
import { submittedKeys } from '@/domain/indic/inverse';
import { judge, type ExamPreset, type PassVerdict } from '@/domain/indic/presets';
import { scoreTyping, type ScoreResult } from '@/domain/indic/scoring';
import type { IndicLayout } from '@/domain/indic/types';
import { classifyKey } from '@/components/indic/useIndicTest';

/**
 * The Hindi exam engine hook: physical keys (KeyboardEvent.code) → layout engine → text, with each
 * preset's backspace rule, Alt + numpad codes, IME and Caps Lock detection, paste blocking, focus
 * tracking and auto-submit. Keystroke data never leaves this hook; only the score is returned.
 */
export type ExamPhase = 'ready' | 'running' | 'finished';
export type ExamNotice = 'ime' | 'backspace' | 'paste' | 'focus' | null;

export interface TimingEvidence {
  /** Smallest gap between two key presses, ms. */
  minInterKeyMs: number;
  medianInterKeyMs: number;
  pasteEvents: number;
  focusLost: boolean;
}

export interface HindiExamResult {
  score: ScoreResult;
  verdict: PassVerdict;
  typed: string;
  elapsedMs: number;
  evidence: TimingEvidence;
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/u.test(navigator.platform || navigator.userAgent);
const NUMPAD_DIGIT = /^Numpad(\d)$/u;

function median(values: readonly number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function useHindiExam(layout: IndicLayout, preset: ExamPreset, passage: string, backspaceAllowed: boolean) {
  const [engine, setEngine] = useState<EngineState>(emptyState);
  const [phase, setPhase] = useState<ExamPhase>('ready');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [result, setResult] = useState<HindiExamResult | null>(null);
  const [notice, setNotice] = useState<ExamNotice>(null);
  const [capsLock, setCapsLock] = useState(false);
  const [altDigits, setAltDigits] = useState('');
  const engineRef = useRef(engine);
  const startedAt = useRef<number | null>(null);
  const lastKeyAt = useRef<number | null>(null);
  const gaps = useRef<number[]>([]);
  const pastes = useRef(0);
  const focusLost = useRef(false);
  const altBuffer = useRef<string | null>(null);
  const durationMs = preset.durationMinutes * 60_000;

  const commit = useCallback((state: EngineState) => {
    engineRef.current = state;
    setEngine(state);
  }, []);

  const reset = useCallback(() => {
    commit(emptyState());
    setPhase('ready');
    setElapsedMs(0);
    setResult(null);
    setNotice(null);
    startedAt.current = null;
    lastKeyAt.current = null;
    gaps.current = [];
    pastes.current = 0;
    focusLost.current = false;
    altBuffer.current = null;
    setAltDigits('');
  }, [commit]);

  useEffect(() => reset(), [layout, preset, passage, reset]);

  const finish = useCallback(() => {
    if (startedAt.current === null) return;
    const elapsed = Math.min(durationMs, performance.now() - startedAt.current);
    const state = engineRef.current;
    const typed = committedText(state);
    const score = scoreTyping({ passage, typed, elapsedMs: elapsed, keyDepressions: state.keyDepressions, textKeys: submittedKeys(layout, state), rules: preset.rules });
    const verdict = judge(preset, score);
    startedAt.current = null;
    setElapsedMs(elapsed);
    setResult({
      score,
      verdict,
      typed,
      elapsedMs: elapsed,
      evidence: {
        minInterKeyMs: gaps.current.length ? Math.min(...gaps.current) : 0,
        medianInterKeyMs: median(gaps.current),
        pasteEvents: pastes.current,
        focusLost: focusLost.current,
      },
    });
    calmKeys();
    setPhase('finished');
  }, [durationMs, layout, passage, preset]);

  // Auto-submit when time runs out.
  useEffect(() => {
    if (phase !== 'running') return undefined;
    const timer = window.setInterval(() => {
      if (startedAt.current === null) return;
      const elapsed = performance.now() - startedAt.current;
      setElapsedMs(elapsed);
      if (elapsed >= durationMs) finish();
    }, 250);
    return () => window.clearInterval(timer);
  }, [durationMs, finish, phase]);

  // The attempt must finish with the tab in focus to count for the leaderboard.
  useEffect(() => {
    if (phase !== 'running') return undefined;
    const lost = () => {
      focusLost.current = true;
      setNotice('focus');
    };
    const visibility = () => document.visibilityState === 'hidden' && lost();
    window.addEventListener('blur', lost);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', lost);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [phase]);

  const apply = useCallback(
    (stroke: Parameters<typeof press>[2]) => {
      const outcome = press(layout, engineRef.current, stroke);
      if (!outcome.accepted) return;
      const now = performance.now();
      if (lastKeyAt.current !== null) gaps.current.push(now - lastKeyAt.current);
      lastKeyAt.current = now;
      if (notice === 'backspace' || notice === 'paste') setNotice(null);
      commit(outcome.state);
      if (startedAt.current === null) {
        startedAt.current = now;
        setPhase('running');
      }
    },
    [commit, layout, notice],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (phase === 'finished') return;
      setCapsLock(event.getModifierState('CapsLock'));
      if (startedAt.current !== null && performance.now() - startedAt.current >= durationMs) {
        event.preventDefault();
        finish();
        return;
      }
      // Alt + numpad digits: collected while Alt is held, typed when Alt is released.
      if (layout.altCodes && event.altKey && !event.ctrlKey && !event.getModifierState('AltGraph')) {
        if (event.code === 'AltLeft' || event.code === 'AltRight') {
          altBuffer.current = '';
          setAltDigits('');
          event.preventDefault();
          return;
        }
        const digit = NUMPAD_DIGIT.exec(event.code)?.[1];
        if (digit !== undefined && altBuffer.current !== null) {
          altBuffer.current += digit;
          setAltDigits(altBuffer.current);
          event.preventDefault();
          return;
        }
      }
      const action = classifyKey({
        code: event.code,
        key: event.key,
        shiftKey: event.shiftKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        isComposing: event.nativeEvent.isComposing,
        altGraph: event.getModifierState('AltGraph'),
        mac: IS_MAC,
      });
      if (action.type === 'pass') return;
      if (action.type === 'ime') {
        setNotice('ime');
        return;
      }
      event.preventDefault();
      if (action.type === 'swallow') return;
      if (action.type === 'backspace') {
        if (!backspaceAllowed) {
          setNotice('backspace');
          return;
        }
        if (phase === 'running') commit(backspace(engineRef.current, layout));
        return;
      }
      // Kruti Dev and DevLys: Caps Lock types capitals, which are the shifted glyphs (as in a Kruti Dev text box).
      const caps = Boolean(layout.legacy) && event.getModifierState('CapsLock') && /^Key[A-Z]$/u.test(event.code);
      apply({ code: event.code, shift: caps ? !action.shift : action.shift, altGraph: action.altGraph });
    },
    [apply, backspaceAllowed, commit, durationMs, finish, layout, phase],
  );

  const onKeyUp = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if ((event.code === 'AltLeft' || event.code === 'AltRight') && altBuffer.current !== null) {
        const digits = altBuffer.current;
        altBuffer.current = null;
        setAltDigits('');
        event.preventDefault();
        if (digits && phase !== 'finished') apply({ code: 'AltCode', altCode: digits });
      }
    },
    [apply, phase],
  );

  const onPaste = useCallback((event: ClipboardEvent<HTMLElement> | DragEvent<HTMLElement>) => {
    event.preventDefault();
    pastes.current += 1;
    setNotice('paste');
  }, []);

  const onCompositionStart = useCallback(() => setNotice('ime'), []);

  return {
    engine,
    shown: displayText(engine),
    typed: committedText(engine),
    phase,
    elapsedMs,
    remainingMs: Math.max(0, durationMs - elapsedMs),
    durationMs,
    result,
    notice,
    capsLock,
    altDigits,
    handlers: { onKeyDown, onKeyUp, onPaste, onDrop: onPaste, onCompositionStart },
    finish,
    reset,
  };
}
