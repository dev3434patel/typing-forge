import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { calmKeys } from '@/lib/calm-keys';
import { committedText, displayText, keySpec, replay } from '@/domain/indic/engine';
import { planKeystrokes } from '@/domain/indic/inverse';
import type { IndicLayout, KeyStroke } from '@/domain/indic/types';
import { classifyKey } from '@/components/indic/useIndicTest';
import { formatNumber, type HindiUiLocale } from './i18n';
import { FINGER_NAME, fingerFor, keyLabel } from './keyboard-model';
import { KeyboardView } from './KeyboardView';

export interface DrillOutcome {
  words: number;
  correct: number;
  accuracy: number;
  wpm: number;
  /** Key spec -> times a different key was pressed where this one was needed. */
  keyErrors: Record<string, number>;
  wrongWords: string[];
}

interface Props {
  locale: HindiUiLocale;
  layout: IndicLayout;
  words: readonly string[];
  fontStack: string;
  /** Show the next key and finger (lessons); off for review drills once the learner is ready. */
  guide?: boolean;
  onDone: (outcome: DrillOutcome) => void;
}

const NUMPAD_DIGIT = /^Numpad(\d)$/u;

/**
 * Word-by-word drill with a live guide: the next key lights up on the keyboard with the finger to use.
 * The guide follows the typewriter order the exam expects (for Remington, ि before its consonant).
 */
export function DrillPad({ locale, layout, words, fontStack, guide = true, onDone }: Props) {
  const [index, setIndex] = useState(0);
  const [strokes, setStrokes] = useState<KeyStroke[]>([]);
  const [marks, setMarks] = useState<boolean[]>([]);
  const [altDigits, setAltDigits] = useState<string | null>(null);
  const keyErrors = useRef<Record<string, number>>({});
  const missedAt = useRef<Set<number>>(new Set());
  const startedAt = useRef<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setIndex(0);
    setStrokes([]);
    setMarks([]);
    keyErrors.current = {};
    missedAt.current = new Set();
    startedAt.current = null;
    boxRef.current?.focus({ preventScroll: true });
  }, [words, layout]);

  const target = words[index] ?? '';
  const plan = useMemo(() => planKeystrokes(layout, target).keys, [layout, target]);
  const state = useMemo(() => replay(layout, strokes), [layout, strokes]);
  const typed = committedText(state);
  const specs = strokes.map(keySpec);
  const onTrack = specs.every((spec, position) => plan[position] === spec);
  const complete = typed === target;
  const next = complete ? 'Space' : onTrack ? plan[specs.length] : 'Backspace';
  const nextCode = next?.split('+').at(-1) ?? '';
  const finger = next && next !== 'Backspace' && !next.startsWith('Alt+') ? FINGER_NAME[fingerFor(nextCode)][locale] : null;

  const finish = (finalMarks: boolean[]) => {
    const minutes = startedAt.current ? (performance.now() - startedAt.current) / 60_000 : 0;
    const correct = finalMarks.filter(Boolean).length;
    calmKeys();
    onDone({
      words: finalMarks.length,
      correct,
      accuracy: finalMarks.length ? Math.round((correct / finalMarks.length) * 1000) / 10 : 0,
      wpm: minutes > 0 ? Math.round((correct / minutes) * 10) / 10 : 0,
      keyErrors: keyErrors.current,
      wrongWords: words.filter((_, position) => finalMarks[position] === false),
    });
  };

  const push = (stroke: KeyStroke) => {
    if (startedAt.current === null) startedAt.current = performance.now();
    const spec = keySpec(stroke);
    const position = strokes.length;
    if (onTrack && plan[position] !== undefined && plan[position] !== spec && !missedAt.current.has(position)) {
      missedAt.current.add(position);
      keyErrors.current[plan[position]] = (keyErrors.current[plan[position]] ?? 0) + 1;
    }
    setStrokes((current) => [...current, stroke]);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (layout.altCodes && event.altKey && !event.ctrlKey && !event.getModifierState('AltGraph')) {
      if (event.code === 'AltLeft' || event.code === 'AltRight') {
        setAltDigits('');
        event.preventDefault();
        return;
      }
      const digit = NUMPAD_DIGIT.exec(event.code)?.[1];
      if (digit !== undefined && altDigits !== null) {
        setAltDigits(altDigits + digit);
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
      mac: false,
    });
    if (action.type === 'pass' || action.type === 'ime') return;
    event.preventDefault();
    if (action.type === 'swallow') return;
    if (action.type === 'backspace') {
      setStrokes((current) => current.slice(0, -1));
      return;
    }
    if (event.code === 'Space') {
      if (!strokes.length) return;
      const finalMarks = [...marks, complete];
      setMarks(finalMarks);
      setStrokes([]);
      missedAt.current = new Set();
      if (index + 1 >= words.length) finish(finalMarks);
      else setIndex(index + 1);
      return;
    }
    const caps = Boolean(layout.legacy) && event.getModifierState('CapsLock') && /^Key[A-Z]$/u.test(event.code);
    push({ code: event.code, shift: caps ? !action.shift : action.shift, altGraph: action.altGraph });
  };

  const onKeyUp = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.code === 'AltLeft' || event.code === 'AltRight') && altDigits !== null) {
      const digits = altDigits;
      setAltDigits(null);
      event.preventDefault();
      if (digits) push({ code: 'AltCode', altCode: digits });
    }
  };

  return (
    <div className="space-y-4">
      <div className="hx-drill-words" lang="hi" style={{ fontFamily: fontStack }} aria-label={locale === 'hi' ? 'अभ्यास के शब्द' : 'Drill words'}>
        {words.map((word, position) => (
          <span key={position} data-state={position === index ? 'current' : marks[position] === undefined ? undefined : marks[position] ? 'ok' : 'bad'}>
            {word}
          </span>
        ))}
      </div>
      <div
        ref={boxRef}
        className="hx-drill-input"
        role="textbox"
        tabIndex={0}
        lang="hi"
        aria-label={locale === 'hi' ? 'यहाँ टाइप करें' : 'Type here'}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onPaste={(event) => event.preventDefault()}
        style={{ fontFamily: fontStack }}
        data-wrong={!onTrack && !complete}
      >
        <span>{displayText(state)}</span>
        <span className="hx-caret" aria-hidden="true" />
      </div>
      {guide ? (
        <p className="hx-guide" aria-live="polite">
          {next === 'Backspace' ? (
            <>{locale === 'hi' ? 'गलत कुंजी। बैकस्पेस दबाकर सुधारें।' : 'Wrong key. Press Backspace to fix it.'}</>
          ) : next ? (
            <>
              {locale === 'hi' ? 'अगली कुंजी' : 'Next key'} <kbd>{keyLabel(next)}</kbd>
              {finger ? <span> · {locale === 'hi' ? `${finger} से` : `with your ${finger}`}</span> : null}
              {altDigits !== null ? <span className="font-mono"> · Alt {altDigits}</span> : null}
            </>
          ) : null}
        </p>
      ) : null}
      {guide ? (
        <div className="hk-scroll">
          <KeyboardView layout={layout} next={next && next !== 'Backspace' && !next.startsWith('Alt+') ? [next] : []} fingers label={locale === 'hi' ? 'कीबोर्ड' : 'Keyboard'} fontStack={fontStack} showAltGr={layout.family === 'inscript'} />
        </div>
      ) : null}
      <p className="hx-note">
        {formatNumber(Math.min(index + 1, words.length))} / {formatNumber(words.length)} · {locale === 'hi' ? 'हर शब्द के बाद स्पेस दबाएँ।' : 'Press Space after each word.'}
      </p>
    </div>
  );
}
