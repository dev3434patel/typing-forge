import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { displayText, type EngineState } from '@/domain/indic/engine';
import { followPassage } from '@/domain/indic/follow';
import { tokenize } from '@/domain/indic/scoring';
import type { TestPhase } from './useIndicTest';

interface Props {
  passage: string;
  engine: EngineState;
  phase: TestPhase;
  fontStack: string;
  lang: string;
  highlightCurrentWord: boolean;
  /** Practice: colour typed words green or red. Exam presets leave the passage plain. */
  colourTypedWords: boolean;
  remainingMs: number;
  notice: string | null;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onFinish: () => void;
}

function clock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function IndicTestSurface({ passage, engine, phase, fontStack, lang, highlightCurrentWord, colourTypedWords, remainingMs, notice, onKeyDown, onFinish }: Props) {
  const inputRef = useRef<HTMLDivElement>(null);
  const currentWordRef = useRef<HTMLSpanElement>(null);
  const passageWords = useMemo(() => tokenize(passage), [passage]);
  const shown = displayText(engine);
  const typedWords = useMemo(() => tokenize(shown), [shown]);
  const finishedWords = shown === '' || /\s$/u.test(shown) ? typedWords.length : Math.max(0, typedWords.length - 1);
  const finishedText = typedWords.slice(0, finishedWords).join(' ');
  const { states, at: currentIndex } = useMemo(() => followPassage(passageWords, tokenize(finishedText)), [passageWords, finishedText]);

  useEffect(() => {
    currentWordRef.current?.scrollIntoView({ block: 'nearest' });
  }, [currentIndex]);
  useEffect(() => {
    const box = inputRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [shown]);
  useEffect(() => {
    if (phase === 'ready') inputRef.current?.focus({ preventScroll: true });
  }, [phase, passage]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {phase === 'ready' ? 'Click the typing box and start typing. The timer starts with your first key.' : phase === 'running' ? 'Test running' : 'Test finished'}
        </p>
        <div className="flex items-center gap-3">
          <span className="font-mono text-2xl font-semibold tabular-nums" aria-label="Time left" role="timer">
            {clock(remainingMs)}
          </span>
          {phase === 'running' ? (
            <button type="button" className="forge-button-secondary" onClick={onFinish}>
              Submit now
            </button>
          ) : null}
        </div>
      </div>

      <div
        className="panel max-h-64 overflow-y-auto p-4 sm:p-5 text-lg leading-[2.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        style={{ fontFamily: fontStack }}
        lang={lang}
        role="region"
        aria-label="Passage to type"
        // Scrollable, so keyboard users must be able to reach it (WCAG 2.1.1).
        tabIndex={0}
      >
        {passageWords.map((word, index) => {
          const isCurrent = index === currentIndex && phase !== 'finished';
          const state = colourTypedWords ? states[index] : undefined;
          const className = [
            'rounded px-0.5',
            isCurrent && highlightCurrentWord ? 'bg-primary/15 text-foreground' : '',
            state === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : state ? 'text-destructive underline decoration-dotted' : '',
          ].join(' ');
          return (
            <span key={index} ref={isCurrent ? currentWordRef : undefined} className={className}>
              {word}{' '}
            </span>
          );
        })}
      </div>

      <div
        ref={inputRef}
        role="textbox"
        aria-multiline="true"
        aria-label="Type the passage here"
        aria-readonly={phase === 'finished'}
        tabIndex={0}
        lang={lang}
        onKeyDown={onKeyDown}
        onPaste={(event) => event.preventDefault()}
        onDrop={(event) => event.preventDefault()}
        className="panel min-h-36 max-h-56 overflow-y-auto p-4 sm:p-5 text-lg leading-[2.1] outline-none focus-visible:ring-2 focus-visible:ring-primary whitespace-pre-wrap break-words"
        style={{ fontFamily: fontStack }}
      >
        {shown}
        {phase !== 'finished' ? <span aria-hidden="true" className="ml-px inline-block h-6 w-0.5 translate-y-1 animate-pulse bg-primary" /> : null}
      </div>
      {notice ? (
        <p role="status" className="text-sm text-amber-700 dark:text-amber-400">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
