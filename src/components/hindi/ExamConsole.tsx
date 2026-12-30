import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { followPassage } from '@/domain/indic/follow';
import { LEGACY_ENCODINGS } from '@/domain/indic/legacy';
import type { ExamPreset } from '@/domain/indic/presets';
import { tokenize } from '@/domain/indic/scoring';
import type { IndicLayout } from '@/domain/indic/types';
import { formatNumber, t, type HindiStringId, type HindiUiLocale } from './i18n';
import { KeyboardView } from './KeyboardView';
import { clock, layoutName, presetName } from './labels';
import type { ResolvedPassage } from './setup-model';
import { useHindiExam, type HindiExamResult } from './useHindiExam';

interface Props {
  locale: HindiUiLocale;
  layout: IndicLayout;
  preset: ExamPreset;
  passage: ResolvedPassage;
  backspaceAllowed: boolean;
  fontStack: string;
  candidate: string;
  onFinished: (result: HindiExamResult) => void;
  onQuit: () => void;
}

const SERIF_STACK = '"Noto Serif Devanagari Variable", "Noto Serif Devanagari", "Kokila", serif';
const VIEW_KEY = 'sparowtype.hindi.console.v1';
const TEXT_SIZES = [1.1, 1.3, 1.55] as const;

interface ConsoleView {
  strict: boolean;
  serif: boolean;
  localFont: boolean;
  keyboard: boolean;
  size: number;
}

function loadView(): ConsoleView {
  const fallback: ConsoleView = { strict: false, serif: false, localFont: false, keyboard: false, size: 1 };
  try {
    return { ...fallback, ...(JSON.parse(window.localStorage.getItem(VIEW_KEY) ?? '{}') as Partial<ConsoleView>) };
  } catch {
    return fallback;
  }
}

const NOTICE_TEXT: Record<NonNullable<ReturnType<typeof useHindiExam>['notice']>, HindiStringId> = {
  ime: 'imeWarning',
  backspace: 'backspaceBlocked',
  paste: 'pasteBlocked',
  focus: 'focusLost',
};

/**
 * The exam screen, modelled on the panes of the software used in SSC, CPCT and court tests: candidate bar
 * and timer on top, the passage above, the answer box below. Strict mode hides every counter.
 */
export function ExamConsole({ locale, layout, preset, passage, backspaceAllowed, fontStack, candidate, onFinished, onQuit }: Props) {
  const tr = (id: HindiStringId) => t(id, locale);
  const exam = useHindiExam(layout, preset, passage.text, backspaceAllowed);
  const [view, setView] = useState<ConsoleView>(loadView);
  const [confirming, setConfirming] = useState<'submit' | 'leave' | null>(null);
  const typingRef = useRef<HTMLDivElement>(null);
  const passageRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<HTMLSpanElement>(null);

  const updateView = (patch: Partial<ConsoleView>) => {
    setView((current) => {
      const next = { ...current, ...patch };
      try {
        window.localStorage.setItem(VIEW_KEY, JSON.stringify(next));
      } catch {
        // Not remembered.
      }
      return next;
    });
  };

  const reported = useRef<HindiExamResult | null>(null);
  useEffect(() => {
    if (!exam.result || reported.current === exam.result) return;
    reported.current = exam.result;
    onFinished(exam.result);
  }, [exam.result, onFinished]);
  useEffect(() => typingRef.current?.focus({ preventScroll: true }), []);

  const passageWords = useMemo(() => tokenize(passage.text), [passage.text]);
  const typedWords = useMemo(() => tokenize(exam.shown), [exam.shown]);
  const finishedWords = exam.shown === '' || /\s$/u.test(exam.shown) ? typedWords.length : Math.max(0, typedWords.length - 1);
  // The words before the one being typed stay the same from key to key.
  const finishedText = typedWords.slice(0, finishedWords).join(' ');
  const { states, at: currentIndex } = useMemo(() => followPassage(passageWords, tokenize(finishedText), preset.rules), [passageWords, finishedText, preset.rules]);
  const practice = !preset.exam;
  const highlight = preset.highlightCurrentWord && !view.strict;
  const scroll = preset.scroll ?? 'auto-line';

  useEffect(() => {
    if (scroll === 'none') return;
    const word = currentRef.current;
    const pane = passageRef.current;
    if (!word || !pane) return;
    const top = word.offsetTop - pane.offsetTop;
    if (top < pane.scrollTop || top > pane.scrollTop + pane.clientHeight - word.offsetHeight * 1.5) {
      pane.scrollTo({ top: Math.max(0, top - word.offsetHeight), behavior: scroll === 'smooth' ? 'smooth' : 'auto' });
    }
  }, [currentIndex, scroll]);
  useEffect(() => {
    const box = typingRef.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [exam.shown]);

  const keepTyping = () => {
    setConfirming(null);
    typingRef.current?.focus({ preventScroll: true });
  };
  const legacy = layout.legacy ? LEGACY_ENCODINGS[layout.legacy.encoding] : null;
  const useLocalFont = Boolean(legacy && view.localFont);
  const localFamily = layout.legacy?.encoding === 'devlys-010' ? '"SparowLocalDevLys"' : '"SparowLocalKruti"';
  const paneFont = useLocalFont ? localFamily : view.serif ? SERIF_STACK : fontStack;
  const passageText = useLocalFont && legacy ? legacy.fromUnicode(passage.text) : null;
  const typedText = useLocalFont ? exam.engine.legacy ?? '' : exam.shown;
  const progress = exam.durationMs ? Math.min(100, (exam.elapsedMs / exam.durationMs) * 100) : 0;
  const minutes = exam.elapsedMs / 60_000;
  const liveGross = minutes > 0.05 ? Math.round(typedWords.length / minutes) : 0;
  const style = { '--hx-text-size': `${TEXT_SIZES[view.size] ?? 1.3}rem` } as CSSProperties;

  return (
    <section className="hx-console" data-strict={view.strict} aria-label={presetName(preset, locale)} style={style}>
      <div className="hx-console-bar">
        <dl>
          <div>
            <dt>{tr('candidate')}</dt>
            <dd>{candidate}</dd>
          </div>
          <div>
            <dt>{tr('step1')}</dt>
            <dd>{presetName(preset, locale)}</dd>
          </div>
          <div>
            <dt>{tr('step2')}</dt>
            <dd>{layoutName(layout, locale)}</dd>
          </div>
        </dl>
        <div className="hx-timer">
          <span className="text-xs text-muted-foreground">{tr('timeLeft')}</span>
          <span className="hx-timer-value" role="timer" aria-live="off" data-low={exam.phase === 'running' && exam.remainingMs < 60_000}>
            {clock(exam.remainingMs)}
          </span>
          <button type="button" className="forge-button" onClick={() => setConfirming('submit')} disabled={exam.phase !== 'running'}>
            {tr('submit')}
          </button>
        </div>
      </div>
      <div className="hx-progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>

      <div className="hx-console-body">
        <div className="hx-panes">
          <div className="hx-pane-label">
            <span>{tr('passagePane')}</span>
            <span>
              {formatNumber(passage.words)} {tr('words').toLowerCase()}
            </span>
          </div>
          <div
            ref={passageRef}
            className="hx-passage"
            data-scroll={scroll}
            role="region"
            aria-label={tr('passagePane')}
            tabIndex={0}
            lang="hi"
            style={{ fontFamily: paneFont }}
            onCopy={(event) => event.preventDefault()}
          >
            {passageText !== null
              ? passageText
              : passageWords.map((word, index) => {
                  const isCurrent = index === currentIndex;
                  return (
                    <span
                      key={index}
                      ref={isCurrent ? currentRef : undefined}
                      className="hx-w"
                      data-current={(highlight && isCurrent) || undefined}
                      data-state={practice && !view.strict ? states[index] : undefined}
                    >
                      {word}{' '}
                    </span>
                  );
                })}
          </div>
          <div className="hx-pane-label">
            <span>{tr('typingPane')}</span>
            {exam.altDigits ? <span className="font-mono">Alt + {exam.altDigits}</span> : <span>{layoutName(layout, locale)}</span>}
          </div>
          <div
            ref={typingRef}
            className="hx-typing"
            role="textbox"
            aria-multiline="true"
            aria-label={tr('typingPaneLabel')}
            tabIndex={0}
            lang="hi"
            spellCheck={false}
            data-idle={exam.phase === 'ready' && !typedText}
            data-placeholder={tr('startHint')}
            style={{ fontFamily: paneFont }}
            {...exam.handlers}
          >
            {typedText}
            <span className="hx-caret" aria-hidden="true" />
          </div>
        </div>

        <aside className="hx-side" aria-label={locale === 'hi' ? 'टेस्ट विकल्प' : 'Test options'}>
          <div className="hx-counters" aria-live="off">
            <div className="hx-counter">
              <span>{tr('words')}</span>
              <strong>{formatNumber(typedWords.length)}</strong>
            </div>
            <div className="hx-counter">
              <span>{tr('keystrokes')}</span>
              <strong>{formatNumber(exam.engine.keyDepressions)}</strong>
            </div>
            <div className="hx-counter">
              <span>{tr('grossWpm')}</span>
              <strong>{liveGross}</strong>
            </div>
            <div className="hx-counter">
              <span>{locale === 'hi' ? 'बैकस्पेस' : 'Backspace'}</span>
              <strong>{backspaceAllowed ? (locale === 'hi' ? 'चालू' : 'On') : locale === 'hi' ? 'बंद' : 'Off'}</strong>
            </div>
          </div>
          <div className="hx-toggles">
            <label className="hx-toggle">
              <input type="checkbox" checked={view.strict} onChange={(event) => updateView({ strict: event.target.checked })} />
              <span>
                {tr('strict')}
                <small>{tr('strictHint')}</small>
              </span>
            </label>
            <label className="hx-toggle">
              <input type="checkbox" checked={view.serif} disabled={useLocalFont} onChange={(event) => updateView({ serif: event.target.checked })} />
              <span>{tr('serifPassage')}</span>
            </label>
            {legacy ? (
              <label className="hx-toggle">
                <input type="checkbox" checked={view.localFont} onChange={(event) => updateView({ localFont: event.target.checked })} />
                <span>
                  {tr('localKruti')}
                  <small>
                    {locale === 'hi'
                      ? 'फ़ॉन्ट आपके कंप्यूटर में होना चाहिए। अंग्रेज़ी अक्षर दिखें तो फ़ॉन्ट नहीं है।'
                      : 'The font must be installed on this computer. If you see English letters, it is not.'}
                  </small>
                </span>
              </label>
            ) : null}
            <label className="hx-toggle">
              <input type="checkbox" checked={view.keyboard} onChange={(event) => updateView({ keyboard: event.target.checked })} />
              <span>{tr('keyboardShow')}</span>
            </label>
          </div>
          <div className="hx-segment" role="group" aria-label={locale === 'hi' ? 'अक्षर आकार' : 'Text size'}>
            {TEXT_SIZES.map((_, index) => (
              <button key={index} type="button" aria-pressed={view.size === index} onClick={() => updateView({ size: index })} style={{ fontSize: `${0.75 + index * 0.15}rem` }}>
                {locale === 'hi' ? 'अ' : 'A'}
              </button>
            ))}
          </div>
        </aside>
      </div>

      {exam.notice || exam.capsLock ? (
        <div className="space-y-2 px-4 pb-1 pt-3" role="status">
          {exam.notice ? (
            <p className="hx-notice" data-tone={exam.notice === 'ime' || exam.notice === 'focus' ? 'bad' : undefined}>
              {tr(NOTICE_TEXT[exam.notice])}
            </p>
          ) : null}
          {exam.capsLock && !layout.legacy ? <p className="hx-notice">{tr('capsWarning')}</p> : null}
        </div>
      ) : null}

      {view.keyboard ? (
        <div className="hk-scroll border-t border-border px-4 py-4">
          <KeyboardView layout={layout} compact fingers label={`${layout.name} keyboard`} fontStack={fontStack} showAltGr={layout.family === 'inscript'} />
        </div>
      ) : null}

      <div className="hx-console-foot">
        <button type="button" className="forge-button-secondary" onClick={() => (exam.phase === 'running' && typedText ? setConfirming('leave') : onQuit())}>
          {tr('quit')}
        </button>
        <p className="hx-note">{exam.phase === 'ready' ? tr('startHint') : tr('typingPaneLabel')}</p>
      </div>

      {confirming ? (
        <div
          className="hx-confirm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hx-confirm-title"
          onKeyDown={(event) => {
            if (event.key === 'Escape') keepTyping();
          }}
        >
          <div>
            <h2 id="hx-confirm-title" className="text-lg font-semibold">
              {tr(confirming === 'leave' ? 'quitConfirm' : 'submitConfirm')}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {tr('timeLeft')}: <span className="font-mono">{clock(exam.remainingMs)}</span>
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                className="forge-button-secondary"
                autoFocus
                onClick={keepTyping}
              >
                {tr('keepTyping')}
              </button>
              <button
                type="button"
                className="forge-button"
                onClick={() => {
                  setConfirming(null);
                  if (confirming === 'leave') onQuit();
                  else exam.finish();
                }}
              >
                {tr(confirming === 'leave' ? 'quit' : 'yesSubmit')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
