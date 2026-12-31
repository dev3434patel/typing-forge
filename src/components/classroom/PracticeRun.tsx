import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExamConsole } from '@/components/hindi/ExamConsole';
import { loadPassage, resolveLayout, resolvePreset, type HindiTestSetup, type ResolvedPassage } from '@/components/hindi/setup-model';
import type { HindiExamResult } from '@/components/hindi/useHindiExam';
import '@/components/hindi/hindi.css';
import { TypingArea } from '@/components/typing/TypingArea';
import { englishPassage } from '@/domain/classroom/english-passages';
import { longEnough, reached, type Outcome, type Work } from '@/domain/classroom/practice';
import { getLanguage } from '@/domain/indic/layouts';
import { finished } from '@/lib/finished';
import type { SessionConfig, SessionResult } from '@/lib/typing-core/types';
import { say, type Locale } from './words';

interface Props {
  work: Work;
  name: string;
  locale: Locale;
  onDone: (outcome: Outcome) => void;
  onQuit: () => void;
}
const round = (value: number) => Math.round(value * 100) / 100;

/** One test for a class. It writes nothing into the history of the person who owns this browser. */
export function PracticeRun(props: Props) {
  return props.work.language === 'hi' ? <HindiRun {...props} /> : <EnglishRun {...props} />;
}

function HindiRun({ work, name, locale, onDone, onQuit }: Props) {
  const setup = useMemo<HindiTestSetup>(
    () => ({ presetId: work.preset, customMinutes: work.minutes, layoutId: work.layout, style: 'any', difficulty: 0, seed: work.seed, ownText: work.text && longEnough(work.text, work.minutes), backspace: work.backspace }),
    [work],
  );
  const preset = useMemo(() => resolvePreset(setup), [setup]);
  const layout = useMemo(() => resolveLayout(setup, preset), [setup, preset]);
  const [passage, setPassage] = useState<ResolvedPassage | null>(null);
  const [failed, setFailed] = useState(false), [turn, setTurn] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    loadPassage(setup, preset).then((found) => current && setPassage(found)).catch(() => current && setFailed(true));
    return () => { current = false; };
  }, [setup, preset, turn]);
  const done = useCallback(
    ({ score, verdict, elapsedMs }: HindiExamResult) => {
      finished('make');
      const typed = Math.round(score.keystrokeWpm * 5 * score.minutes);
      onDone({ workId: work.id, workTitle: work.title, at: Date.now(), seconds: Math.max(1, round(elapsedMs / 1000)), wpm: score.netWpm, accuracy: score.accuracy, mistakes: score.mistakes, typed, right: Math.round((typed * score.accuracy) / 100), passed: preset.exam ? verdict.passed : reached(work, { wpm: score.netWpm, accuracy: score.accuracy }) });
    },
    [onDone, preset, work],
  );
  if (failed) return <p role="alert" className="panel p-5 text-sm">{say('noPassage', locale)} <button type="button" className="forge-button-secondary ml-3" onClick={() => setTurn((value) => value + 1)}>{say('again', locale)}</button></p>;
  if (!passage) return <p className="panel p-5 text-sm" role="status">{say('loading', locale)}</p>;
  return <div className="hx-page" data-locale={locale}><h1 className="sr-only">{work.title}</h1><ExamConsole locale={locale} layout={layout} preset={preset} passage={passage} backspaceAllowed={preset.exam ? preset.backspaceAllowed : work.backspace} fontStack={getLanguage('hi').fontStack} candidate={name} onFinished={done} onQuit={onQuit} /></div>;
}

function EnglishRun({ work, name, locale, onDone, onQuit }: Props) {
  const [configuration] = useState<SessionConfig>(() => ({
    clientSessionId: crypto.randomUUID(), ownerScope: 'class-practice', mode: 'time', durationMs: work.minutes * 60_000,
    initialTarget: longEnough(work.text ?? englishPassage(work.seed), work.minutes), scoringPolicy: 'prose', language: 'en', privacy: 'private-custom',
    // A test for a class cannot be paused.
    challengeId: work.id,
  }));
  const done = ({ metrics }: SessionResult) => {
    finished('make');
    const wpm = round(metrics.wpm ?? 0), accuracy = round(metrics.inputAccuracy ?? 0);
    onDone({ workId: work.id, workTitle: work.title, at: Date.now(), seconds: Math.max(1, round(metrics.elapsedMs / 1000)), wpm, accuracy, mistakes: metrics.incorrectAttempts, typed: metrics.insertionAttempts, right: Math.min(metrics.insertionAttempts, metrics.correctAttempts), passed: reached(work, { wpm, accuracy }) });
  };
  return <section className="panel p-5 space-y-4" aria-label={work.title}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-xl font-medium">{work.title}</h1><p className="text-sm text-muted-foreground">{name} · {work.minutes} {say(work.minutes === 1 ? 'minute' : 'minutes', locale)}</p></div><button type="button" className="forge-button-secondary" onClick={onQuit}>{say('quit', locale)}</button></div>
    <TypingArea configuration={configuration} onTestComplete={done} autoFocus />
  </section>;
}
