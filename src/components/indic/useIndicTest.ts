import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { backspace, committedText, emptyState, press, type EngineState } from '@/domain/indic/engine';
import { judge, type ExamPreset, type PassVerdict } from '@/domain/indic/presets';
import { scoreTyping, type ScoreResult } from '@/domain/indic/scoring';
import type { IndicLayout } from '@/domain/indic/types';
import { saveIndicResult } from './indic-history';

export type TestPhase = 'ready' | 'running' | 'finished';

export interface IndicTestOptions {
  layout: IndicLayout;
  preset: ExamPreset;
  passage: string;
  backspaceAllowed: boolean;
}

export interface IndicTestResult {
  score: ScoreResult;
  verdict: PassVerdict;
}

/** Keys the page never captures, so browser and accessibility shortcuts keep working. */
const PASS_THROUGH = new Set(['Tab', 'Escape', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12']);

export interface KeyEventLike {
  code: string;
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  isComposing: boolean;
  altGraph: boolean;
}

export type KeyAction =
  | { type: 'pass' }
  | { type: 'ime' }
  | { type: 'backspace' }
  | { type: 'swallow' }
  | { type: 'type'; shift: boolean; altGraph: boolean };

/** Decides what a key press means for the test. Pure, so it can be unit tested without a browser. */
export function classifyKey(event: KeyEventLike): KeyAction {
  if (event.isComposing || event.key === 'Process') return { type: 'ime' };
  if (PASS_THROUGH.has(event.code) || event.metaKey) return { type: 'pass' };
  // Windows reports AltGr as Ctrl+Alt; any other Ctrl combination is a browser shortcut.
  const altGraph = event.altGraph || (event.ctrlKey && event.altKey);
  if (event.ctrlKey && !altGraph) return { type: 'pass' };
  if (event.code === 'Backspace') return { type: 'backspace' };
  if (event.code === 'Enter' || event.code === 'NumpadEnter') return { type: 'swallow' };
  return { type: 'type', shift: event.shiftKey, altGraph };
}

export function useIndicTest({ layout, preset, passage, backspaceAllowed }: IndicTestOptions) {
  const [engine, setEngine] = useState<EngineState>(emptyState);
  const [phase, setPhase] = useState<TestPhase>('ready');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [result, setResult] = useState<IndicTestResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const startedAt = useRef<number | null>(null);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const durationMs = preset.durationMinutes * 60_000;

  const reset = useCallback(() => {
    setEngine(emptyState());
    setPhase('ready');
    setElapsedMs(0);
    setResult(null);
    setNotice(null);
    startedAt.current = null;
  }, []);

  // A new layout, preset or passage starts a fresh test.
  useEffect(() => {
    reset();
  }, [layout, preset, passage, reset]);

  const finish = useCallback(() => {
    if (startedAt.current === null) return;
    const elapsed = Math.min(durationMs, performance.now() - startedAt.current);
    const state = engineRef.current;
    const score = scoreTyping({ passage, typed: committedText(state), elapsedMs: elapsed, keyDepressions: state.keyDepressions, rules: preset.rules });
    const verdict = judge(preset, score);
    setElapsedMs(elapsed);
    setResult({ score, verdict });
    setPhase('finished');
    startedAt.current = null;
    saveIndicResult({
      at: Date.now(),
      language: layout.language,
      layout: layout.id,
      preset: preset.id,
      netWpm: score.netWpm,
      grossWpm: score.grossWpm,
      kdph: score.kdph,
      accuracy: score.accuracy,
      mistakes: score.mistakes,
      passed: verdict.passed,
    });
  }, [durationMs, layout, passage, preset]);

  useEffect(() => {
    if (phase !== 'running') return undefined;
    const timer = window.setInterval(() => {
      if (startedAt.current === null) return;
      const elapsed = performance.now() - startedAt.current;
      setElapsedMs(elapsed);
      if (elapsed >= durationMs) finish();
    }, 200);
    return () => window.clearInterval(timer);
  }, [durationMs, finish, phase]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (phase === 'finished') return;
      const action = classifyKey({
        code: event.code,
        key: event.key,
        shiftKey: event.shiftKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        metaKey: event.metaKey,
        isComposing: event.nativeEvent.isComposing,
        altGraph: event.getModifierState('AltGraph'),
      });
      if (action.type === 'pass') return;
      if (action.type === 'ime') {
        setNotice('An Indian-language keyboard is switched on in your computer. Switch the computer to English (US); SparowType types the layout for you.');
        return;
      }
      event.preventDefault();
      if (action.type === 'swallow') return;
      if (action.type === 'backspace') {
        if (!backspaceAllowed) {
          setNotice('Backspace is switched off for this exam, as in the real test.');
          return;
        }
        if (phase === 'running') setEngine((state) => backspace(state));
        return;
      }
      const outcome = press(layout, engineRef.current, { code: event.code, shift: action.shift, altGraph: action.altGraph });
      if (!outcome.accepted) return;
      setNotice(null);
      setEngine(outcome.state);
      if (phase === 'ready') {
        startedAt.current = performance.now();
        setPhase('running');
      }
    },
    [backspaceAllowed, layout, phase],
  );

  return {
    engine,
    phase,
    elapsedMs,
    remainingMs: Math.max(0, durationMs - elapsedMs),
    durationMs,
    result,
    notice,
    onKeyDown,
    finish,
    reset,
  };
}
