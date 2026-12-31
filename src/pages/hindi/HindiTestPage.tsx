import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { usePreferences } from '@/contexts/PreferencesContext';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { LazyAdSlot } from '@/components/ads/LazyAdSlot';
import { ExamConsole } from '@/components/hindi/ExamConsole';
import { HindiHero, HindiLanding } from '@/components/hindi/HindiLanding';
import { addResult, canBeBest, listResults, newRecordId, personalBests, streakDays, type HindiResultRecord } from '@/components/hindi/history-store';
import { alternatePath, basePath, formatNumber, formatSpeed, localeFromPath, t } from '@/components/hindi/i18n';
import { HINDI_TEST_ROUTES, landingCopy } from '@/components/hindi/landing';
import { layoutName, presetName } from '@/components/hindi/labels';
import { LayoutCheck } from '@/components/hindi/LayoutCheck';
import { Results } from '@/components/hindi/Results';
import { Setup } from '@/components/hindi/Setup';
import {
  backspaceAllowed as resolveBackspace,
  defaultSetup,
  HINDI_EXAM_PRESETS,
  HINDI_LAYOUTS,
  layoutsForPreset,
  loadSetup,
  newSeed,
  resolveLayout,
  loadPassage,
  resolvePreset,
  saveSetup,
  type HindiTestSetup,
  type ResolvedPassage,
} from '@/components/hindi/setup-model';
import type { HindiExamResult } from '@/components/hindi/useHindiExam';
import { PASSAGE_COUNT } from '@/domain/indic/passages/bank/model';
import { getLanguage, getLayout } from '@/domain/indic/layouts';
import { getPreset } from '@/domain/indic/presets';
import { finished as workDone } from '@/lib/finished';
import { useTestStore } from '@/stores/test-store';
import { useAuth } from '@/hooks/useAuth';
import { PRO_OFFERED, useHindiPro } from '@/components/hindi/useEntitlement';
import { FREE_HISTORY_LIMIT } from '@/domain/indic/plans';
import { ProNote } from '@/components/hindi/ProNote';
import '@/components/hindi/hindi.css';

type Stage = 'setup' | 'check' | 'exam' | 'result';
const CHECKED_KEY = 'sparowtype.hindi.layout-checked.v1';

function checkedLayouts(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(CHECKED_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}
function markChecked(layoutId: string) {
  try {
    const known = checkedLayouts();
    known.add(layoutId);
    window.localStorage.setItem(CHECKED_KEY, JSON.stringify([...known]));
  } catch {
    // Asked again next time.
  }
}

function useTouchOnly(): boolean {
  const [touchOnly, setTouchOnly] = useState(false);
  useEffect(() => {
    setTouchOnly(Boolean(window.matchMedia?.('(hover: none) and (pointer: coarse)').matches));
  }, []);
  return touchOnly;
}

/**
 * Hindi typing test pages (/hindi-typing-test, exam and layout pages, and their /hi/ versions):
 * a three-step setup, an optional layout check, the exam console and the result report.
 */
export default function HindiTestPage() {
  const { pathname } = useLocation();
  const locale = localeFromPath(pathname);
  const path = basePath(pathname);
  const route = HINDI_TEST_ROUTES.find((candidate) => candidate.path === path) ?? HINDI_TEST_ROUTES[0];
  const copy = landingCopy(route.path, locale) ?? landingCopy('/hindi-typing-test', locale)!;
  const { user } = useAuth();
  const { pro, signedIn } = useHindiPro();
  const touchOnly = useTouchOnly();
  const navigate = useNavigate();
  const { updatePreferences } = usePreferences();
  const setSettings = useTestStore((state) => state.setSettings);
  const fontStack = getLanguage('hi').fontStack;

  const [setup, setSetup] = useState<HindiTestSetup>(() => defaultSetup({ presetId: route.preset, layoutId: route.layout }));
  const [stage, setStage] = useState<Stage>('setup');
  const [result, setResult] = useState<HindiExamResult | null>(null);
  const [record, setRecord] = useState<{ id: string; best: boolean } | null>(null);
  const [history, setHistory] = useState<HindiResultRecord[]>([]);
  const [attempt, setAttempt] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);

  // A new route (or language) opens on that page's own exam and layout; the general page remembers the last setup.
  useEffect(() => {
    setSetup(defaultSetup({ presetId: route.preset, layoutId: route.layout, ...(route.remember ? loadSetup() : {}) }));
    setStage('setup');
    setResult(null);
  }, [route]);

  useEffect(() => {
    let live = true;
    void listResults().then((records) => live && setHistory(records));
    return () => {
      live = false;
    };
  }, [record]);

  // Pro-only choices (custom length, own passage) fall back to the free defaults without Pro.
  const effective = useMemo<HindiTestSetup>(
    () => (pro ? setup : { ...setup, presetId: setup.presetId === 'custom' ? 'practice-10' : setup.presetId, ownText: null }),
    [pro, setup],
  );
  const preset = useMemo(() => resolvePreset(effective), [effective]);
  const allowedLayouts = useMemo(() => layoutsForPreset(preset), [preset]);
  const layout = useMemo(() => resolveLayout(effective, preset), [effective, preset]);
  const [passage, setPassage] = useState<ResolvedPassage | null>(null);
  const [passageFailed, setPassageFailed] = useState(false);
  const [passageTry, setPassageTry] = useState(0);
  // "Another passage" from the results starts the test as soon as the new passage has loaded.
  const [startWhenReady, setStartWhenReady] = useState(false);
  useEffect(() => {
    let live = true;
    setPassage(null);
    setPassageFailed(false);
    loadPassage(effective, preset).then(
      (loaded) => live && setPassage(loaded),
      () => {
        if (!live) return;
        setPassageFailed(true);
        setStartWhenReady(false);
        // "Another passage" waits on the results page. The message and the retry button are in the setup.
        setStage((current) => (current === 'result' ? 'setup' : current));
      },
    );
    return () => {
      live = false;
    };
    // Only the passage fields matter; layout or backspace changes keep the same passage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effective.ownText, effective.style, effective.difficulty, effective.seed, preset, passageTry]);
  const backspace = resolveBackspace(effective, preset);

  const change = useCallback((patch: Partial<HindiTestSetup>) => {
    setSetup((current) => {
      const next = { ...current, ...patch };
      if (route.remember) saveSetup(next);
      return next;
    });
  }, [route.remember]);

  // At once: with "auto" the page would glide (index.css), and a click could miss the button that is still moving.
  const scrollTop = () => topRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });

  const start = () => {
    setResult(null);
    setRecord(null);
    setAttempt((value) => value + 1);
    setStage(checkedLayouts().has(layout.id) ? 'exam' : 'check');
    scrollTop();
  };

  useEffect(() => {
    if (!startWhenReady || !passage) return;
    setStartWhenReady(false);
    start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startWhenReady, passage]);

  const finished = useCallback(
    (outcome: HindiExamResult) => {
      setResult(outcome);
      setStage('result');
      // The ads that left during the test may come back (lib/ads/work-time.ts).
      workDone('make', { kind: 'exam', name: preset.name, nameHi: preset.nameHi, wpm: outcome.score.netWpm, accuracy: outcome.score.accuracy, passed: outcome.verdict.passed });
      scrollTop();
      const id = newRecordId();
      const entry: HindiResultRecord = {
        id,
        at: Date.now(),
        presetId: preset.id,
        layoutId: layout.id,
        passageId: passage?.id ?? 'unknown',
        durationSeconds: Math.round(outcome.elapsedMs / 1000),
        netWpm: outcome.score.netWpm,
        grossWpm: outcome.score.grossWpm,
        accuracy: outcome.score.accuracy,
        errorPercent: outcome.score.errorPercent,
        kdph: outcome.score.kdph,
        fullMistakes: outcome.score.fullMistakes,
        halfMistakes: outcome.score.halfMistakes,
        typedWords: outcome.score.typedWords,
        passed: outcome.verdict.passed,
      };
      const previousBest = personalBests(history).get(`${preset.id}|${layout.id}`);
      const best = canBeBest(entry) && (!previousBest || entry.netWpm > previousBest.netWpm);
      void addResult(entry).then(() => setRecord({ id, best }));
    },
    [history, layout.id, passage?.id, preset.id, preset.name, preset.nameHi],
  );

  const facts = [
    { label: locale === 'hi' ? 'लेआउट' : 'Layouts', value: String(HINDI_LAYOUTS.length) },
    { label: locale === 'hi' ? 'अनुच्छेद' : 'Passages', value: String(PASSAGE_COUNT) },
    streakDays(history) > 0
      ? { label: locale === 'hi' ? 'लगातार दिन' : 'Day streak', value: String(streakDays(history)) }
      : { label: locale === 'hi' ? 'परीक्षा पैटर्न' : 'Exam patterns', value: String(HINDI_EXAM_PRESETS.length) },
  ];
  const focused = stage === 'exam' || stage === 'check';

  return (
    <div className="forge-shell hx-page" data-locale={locale} lang={locale}>
      <Header />
      <main id="main-content" className="forge-main max-w-7xl space-y-8">
        <div ref={topRef} />
        {!focused && stage !== 'result' ? <HindiHero copy={copy} locale={locale} alternate={alternatePath(pathname, locale === 'hi' ? 'en' : 'hi')} facts={facts} /> : null}

        {touchOnly && stage === 'setup' ? (
          <p className="hx-notice">
            {t('touchNotice', locale)} {t('touchLessons', locale)}
          </p>
        ) : null}

        {stage === 'setup' ? (
          <Setup
            locale={locale}
            setup={setup}
            preset={preset}
            layout={layout}
            allowedLayouts={allowedLayouts}
            passage={passage}
            passageFailed={passageFailed}
            onRetryPassage={() => setPassageTry((value) => value + 1)}
            backspace={backspace}
            pro={pro}
            signedIn={signedIn}
            onChange={change}
            onStart={start}
            onTouchPractice={touchOnly ? () => { updatePreferences({ language: 'hi' }); setSettings({ mode: 'time', duration: 30 }); navigate('/'); } : undefined}
          />
        ) : null}

        {stage === 'check' ? (
          <LayoutCheck
            locale={locale}
            layout={layout}
            fontStack={fontStack}
            onSwitch={(layoutId) => change({ layoutId })}
            onDone={() => {
              markChecked(layout.id);
              setStage('exam');
            }}
          />
        ) : null}

        {stage === 'exam' && passage ? (
          <ExamConsole
            key={attempt}
            locale={locale}
            layout={layout}
            preset={preset}
            passage={passage}
            backspaceAllowed={backspace}
            fontStack={fontStack}
            candidate={user?.email ? user.email.split('@')[0] : t('guest', locale)}
            onFinished={finished}
            onQuit={() => setStage('setup')}
          />
        ) : null}

        {stage === 'result' && result && passage ? (
          <Results
            locale={locale}
            layout={layout}
            preset={preset}
            passage={passage}
            result={result}
            fontStack={fontStack}
            recordId={record?.id ?? null}
            personalBest={Boolean(record?.best)}
            onRetry={start}
            onNewPassage={() => {
              change({ seed: newSeed(), ownText: null });
              setStartWhenReady(true);
            }}
            onChangeSetup={() => setStage('setup')}
          />
        ) : null}

        {!focused ? (
          <>
            {history.length ? (
              <section className="hx-card" aria-labelledby="hx-history-title">
                <header>
                  <h2 id="hx-history-title">{t('history', locale)}</h2>
                  <span className="text-xs text-muted-foreground">{t('historyEmpty', locale)}</span>
                </header>
                <Sparkline values={history.slice(0, pro ? 60 : FREE_HISTORY_LIMIT).map((entry) => entry.netWpm).reverse()} label={t('netWpm', locale)} />
                <div className="mt-3 overflow-x-auto" tabIndex={0} role="region" aria-label={t('history', locale)}>
                  <table className="hx-table">
                    <thead>
                      <tr>
                        <th>{locale === 'hi' ? 'तारीख' : 'Date'}</th>
                        <th>{t('step1', locale)}</th>
                        <th>{t('step2', locale)}</th>
                        <th>{t('netWpm', locale)}</th>
                        <th>{t('accuracy', locale)}</th>
                        <th>{t('result', locale)}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.slice(0, pro ? 50 : Math.min(6, FREE_HISTORY_LIMIT)).map((entry) => (
                        <tr key={entry.id}>
                          <td>{new Date(entry.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                          <td>{safePresetName(entry.presetId, locale)}</td>
                          <td>{safeLayoutName(entry.layoutId, locale)}</td>
                          <td className="font-mono">{formatSpeed(entry.netWpm)}</td>
                          <td className="font-mono">{formatNumber(entry.accuracy, 1)}%</td>
                          <td>{entry.passed === null ? t('practice', locale) : entry.passed ? t('passed', locale) : t('failed', locale)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4">
                  {pro ? (
                    <button type="button" className="forge-button-secondary" onClick={() => exportHistory(history)}>
                      {locale === 'hi' ? 'इतिहास CSV में डाउनलोड करें' : 'Download history as CSV'}
                    </button>
                  ) : PRO_OFFERED ? (
                    <ProNote feature="full-history" locale={locale} signedIn={signedIn} />
                  ) : null}
                </div>
              </section>
            ) : null}
            <LazyAdSlot placement="inContent" />
            <HindiLanding copy={copy} locale={locale} path={route.path} />
          </>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}

function safePresetName(id: string, locale: 'en' | 'hi'): string {
  try {
    return presetName(getPreset(id), locale);
  } catch {
    return locale === 'hi' ? 'कस्टम' : 'Custom';
  }
}
function safeLayoutName(id: string, locale: 'en' | 'hi'): string {
  try {
    return layoutName(getLayout(id), locale);
  } catch {
    return id;
  }
}

/** Net speed over the last tests, oldest on the left. */
function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const width = 600;
  const height = 80;
  const points = values.map((value, index) => `${(index / (values.length - 1)) * width},${height - ((value - min) / (max - min || 1)) * (height - 8) - 4}`).join(' ');
  return (
    <svg className="mt-4 w-full" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" role="img" aria-label={`${label}: ${values.join(', ')}`} style={{ height: 80 }}>
      <polyline points={points} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function exportHistory(records: readonly HindiResultRecord[]) {
  const header = ['date', 'preset', 'layout', 'passage', 'seconds', 'net_wpm', 'gross_wpm', 'accuracy', 'error_percent', 'kdph', 'full_mistakes', 'half_mistakes', 'words', 'passed'];
  const rows = records.map((record) =>
    [new Date(record.at).toISOString(), record.presetId, record.layoutId, record.passageId, record.durationSeconds, record.netWpm, record.grossWpm, record.accuracy, record.errorPercent, record.kdph, record.fullMistakes, record.halfMistakes, record.typedWords, record.passed === null ? '' : String(record.passed)].join(','),
  );
  const url = URL.createObjectURL(new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'sparowtyping-hindi-history.csv';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
