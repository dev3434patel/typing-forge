import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { LazyAdSlot } from '@/components/ads/LazyAdSlot';
import { IndicTestSurface } from '@/components/indic/IndicTestSurface';
import { IndicResults } from '@/components/indic/IndicResults';
import { LayoutChart } from '@/components/indic/LayoutChart';
import { INDIC_ROUTES, LANGUAGE_PAGES } from '@/components/indic/indic-routes';
import { readIndicHistory, type IndicHistoryEntry } from '@/components/indic/indic-history';
import { useIndicTest } from '@/components/indic/useIndicTest';
import { INDIC_LANGUAGES, getLanguage, getLayout, layoutsFor } from '@/domain/indic/layouts';
import { buildPassage } from '@/domain/indic/passages';
import { EXAM_PRESETS, getPreset, presetsFor } from '@/domain/indic/presets';
import type { IndicLanguageId } from '@/domain/indic/types';
import { finished } from '@/lib/finished';
import { SEO_ROUTE_DATA } from '@/lib/seo';

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

function useTouchOnly(): boolean {
  const [touchOnly, setTouchOnly] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.('(hover: none) and (pointer: coarse)');
    setTouchOnly(Boolean(query?.matches));
  }, []);
  return touchOnly;
}

export default function IndicTypingTest() {
  const { pathname } = useLocation();
  const route = INDIC_ROUTES.find((candidate) => candidate.path === pathname) ?? INDIC_ROUTES[0];
  const seo = SEO_ROUTE_DATA[route.path];

  const [languageId, setLanguageId] = useState<IndicLanguageId>(route.language);
  const [layoutId, setLayoutId] = useState(route.layout);
  const [presetId, setPresetId] = useState(route.preset);
  const [seed, setSeed] = useState(newSeed);
  const [backspaceWanted, setBackspaceWanted] = useState(true);
  const [highlightWanted, setHighlightWanted] = useState(true);
  const [history, setHistory] = useState<IndicHistoryEntry[]>([]);
  const touchOnly = useTouchOnly();

  // Navigating between Indic routes keeps this component mounted: follow the new route's defaults.
  useEffect(() => {
    setLanguageId(route.language);
    setLayoutId(route.layout);
    setPresetId(route.preset);
  }, [route]);

  const language = getLanguage(languageId);
  const layouts = layoutsFor(languageId);
  const layout = layouts.some((candidate) => candidate.id === layoutId) ? getLayout(layoutId) : layouts[0];
  const presets = presetsFor(languageId);
  const preset = presets.some((candidate) => candidate.id === presetId) ? getPreset(presetId) : presets.find((candidate) => candidate.id.startsWith('practice-')) ?? presets[0];
  const isExam = preset.passMetric !== 'none';
  const backspaceAllowed = preset.backspaceAllowed && backspaceWanted;
  const highlight = isExam ? preset.highlightCurrentWord : highlightWanted;
  const passage = useMemo(() => buildPassage(languageId, preset.durationMinutes, seed).text, [languageId, preset.durationMinutes, seed]);

  const test = useIndicTest({ layout, preset, passage, backspaceAllowed });

  useEffect(() => {
    setHistory(readIndicHistory().filter((entry) => entry.language === languageId).slice(0, 5));
  }, [languageId, test.result]);
  // The ads that left during the test may come back (lib/ads/work-time.ts).
  useEffect(() => {
    if (test.phase !== 'finished') return;
    const score = test.result?.score;
    finished('make', score && { kind: 'indic', name: `${language.name}, ${preset.name}`, nameHi: `${language.name}, ${preset.nameHi ?? preset.name}`, wpm: score.netWpm, accuracy: score.accuracy, passed: test.result?.verdict?.passed });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [test.phase]);

  const running = test.phase === 'running';

  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="forge-main max-w-5xl space-y-8">
        <div>
          <h1 className="text-3xl sm:text-4xl font-semibold">{seo?.h1 ?? `${language.name} typing test`}</h1>
          {seo?.intro ? <p className="mt-4 max-w-3xl text-muted-foreground leading-relaxed">{seo.intro}</p> : null}
          <nav aria-label="Languages" className="mt-5 flex flex-wrap gap-2">
            {INDIC_LANGUAGES.map((candidate) => {
              const page = LANGUAGE_PAGES[candidate.id];
              const current = candidate.id === languageId;
              const label = (
                <>
                  <span lang={candidate.id}>{candidate.nativeName}</span>
                  <span className="text-xs text-muted-foreground">{candidate.name}{candidate.beta ? ' · beta' : ''}</span>
                </>
              );
              if (route.hub || !page) {
                return (
                  <button key={candidate.id} type="button" className="forge-chip" aria-pressed={current} onClick={() => setLanguageId(candidate.id)} disabled={running}>
                    {label}
                  </button>
                );
              }
              if (running) {
                // Leaving mid-test would throw the attempt away; the links come back when it ends.
                return (
                  <span key={candidate.id} className="forge-chip opacity-60" aria-current={current ? 'page' : undefined}>
                    {label}
                  </span>
                );
              }
              return (
                <Link key={candidate.id} to={page} className="forge-chip" aria-current={current ? 'page' : undefined}>
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <section className="panel p-5 sm:p-6 space-y-5" aria-label="Typing test">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1.5 text-sm">
              <span className="font-medium">Keyboard layout</span>
              <select className="forge-input" value={layout.id} onChange={(event) => setLayoutId(event.target.value)} disabled={running}>
                {layouts.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                    {candidate.beta ? ' (beta)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-sm lg:col-span-2">
              <span className="font-medium">Exam or practice</span>
              <select className="forge-input" value={preset.id} onChange={(event) => setPresetId(event.target.value)} disabled={running}>
                {presets.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name} — {candidate.summary}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button type="button" className="forge-button-secondary w-full" onClick={() => setSeed(newSeed())} disabled={running}>
                New passage
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 text-sm">
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2">
              <input type="checkbox" checked={backspaceAllowed} disabled={!preset.backspaceAllowed || running} onChange={(event) => setBackspaceWanted(event.target.checked)} />
              Allow backspace{!preset.backspaceAllowed ? ' (off in this exam)' : ''}
            </label>
            {!isExam ? (
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2">
                <input type="checkbox" checked={highlightWanted} disabled={running} onChange={(event) => setHighlightWanted(event.target.checked)} />
                Highlight the current word
              </label>
            ) : null}
            <span className="text-muted-foreground">
              {preset.durationMinutes} min · {preset.rules.id === 'practice' ? 'practice scoring' : 'SSC mistake rules'}
            </span>
          </div>
          {isExam ? (
            <p className="text-xs text-muted-foreground">
              {preset.source} {preset.note ?? ''} Rules change between recruitments: check your official notification.
            </p>
          ) : null}
          {layout.beta || language.beta ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              Beta: {language.beta ? `${language.name} passages are short and still being reviewed by native editors.` : ''} {layout.beta ? layout.usedFor : ''}
            </p>
          ) : null}
          {touchOnly ? (
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Typing tests need a physical keyboard. Use a laptop or desktop, or connect a keyboard to your phone with an OTG cable.{' '}
              {languageId === 'hi' ? <Link className="underline underline-offset-4" to="/hindi-typing-test">For Hindi there is also practice with the phone’s own keyboard</Link> : null}
            </p>
          ) : null}

          {test.phase === 'finished' && test.result ? (
            <IndicResults
              result={test.result}
              preset={preset}
              fontStack={language.fontStack}
              lang={language.id}
              onRetry={test.reset}
              onNewPassage={() => setSeed(newSeed())}
            />
          ) : (
            <IndicTestSurface
              passage={passage}
              engine={test.engine}
              phase={test.phase}
              fontStack={language.fontStack}
              lang={language.id}
              highlightCurrentWord={highlight}
              colourTypedWords={!isExam}
              remainingMs={test.remainingMs}
              notice={test.notice}
              onKeyDown={test.onKeyDown}
              onFinish={test.finish}
            />
          )}
        </section>

        {!running ? (
          <>
            <details className="panel p-5">
              <summary className="cursor-pointer text-lg font-medium">{layout.name} keyboard chart</summary>
              <p className="mt-2 text-sm text-muted-foreground">{layout.usedFor}</p>
              <div className="mt-4">
                <LayoutChart layout={layout} fontStack={language.fontStack} />
              </div>
              {layout.typewriter ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  Typewriter order: type the short i matra (ि, key F) before its consonant, and the reph (र्, Shift+Z) after its consonant, as on a Remington typewriter. Type a half letter and then A or K to complete it.
                </p>
              ) : null}
            </details>

            {history.length > 0 ? (
              <section className="panel p-5" aria-labelledby="indic-history-title">
                <h2 id="indic-history-title" className="text-lg font-medium">Your recent {language.name} tests</h2>
                <ul className="mt-3 divide-y divide-border text-sm">
                  {history.map((entry) => (
                    <li key={entry.at} className="flex flex-wrap justify-between gap-2 py-2">
                      <span>{new Date(entry.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      <span className="font-mono">
                        {entry.netWpm} net WPM · {entry.accuracy}% · {entry.passed === null ? 'practice' : entry.passed ? 'pass' : 'not yet'}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">Saved only in this browser.</p>
              </section>
            ) : null}

            <LazyAdSlot placement="inContent" />

            <section className="panel p-5 sm:p-7 space-y-3">
              <h2 className="text-xl font-medium">How SparowTyping checks your test</h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Exam presets follow the Staff Selection Commission&apos;s typing evaluation rules. A word left out, a wrong word, an extra or repeated word, and a half-typed word are full mistakes. A missing or extra space inside a word and a punctuation slip are half mistakes. One passage word never costs more than one full mistake, and the part of the passage you did not reach is not counted.
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Net speed is words typed minus mistakes, per minute. Key depressions per hour are counted from the text you submit: its characters and one space between words. Text you deleted and Backspace do not count. Your computer can stay on English: SparowTyping turns your key presses into {language.name} itself.
              </p>
            </section>

            {languageId === 'hi' ? (
              // Focusable, so the table can be scrolled with the keyboard on a narrow screen.
              <section className="panel p-5 sm:p-7 overflow-x-auto" tabIndex={0} aria-labelledby="exam-presets">
                <h2 id="exam-presets" className="text-xl font-medium">Exam presets</h2>
                <table className="mt-4 w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Exam</th>
                      <th className="py-2 pr-4 font-medium">Time</th>
                      <th className="py-2 pr-4 font-medium">Pass mark</th>
                      <th className="py-2 font-medium">Backspace</th>
                    </tr>
                  </thead>
                  <tbody>
                    {EXAM_PRESETS.filter((candidate) => candidate.passMetric !== 'none').map((candidate) => (
                      <tr key={candidate.id} className="border-b border-border align-top">
                        <td className="py-2 pr-4 font-medium">{candidate.name}</td>
                        <td className="py-2 pr-4">{candidate.durationMinutes} min</td>
                        <td className="py-2 pr-4">{candidate.summary}</td>
                        <td className="py-2">{candidate.backspaceAllowed ? 'Allowed' : 'Off'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-xs text-muted-foreground">Taken from published notices. Always check the notification for your recruitment.</p>
              </section>
            ) : null}

            {seo?.faq?.length ? (
              <section className="panel p-5 sm:p-7" aria-labelledby="indic-faq-title">
                <h2 id="indic-faq-title" className="text-xl font-medium">Questions</h2>
                <dl className="mt-4 space-y-4">
                  {seo.faq.map((item) => (
                    <div key={item.q}>
                      <dt className="font-medium">{item.q}</dt>
                      <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.a}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}

            <nav aria-label="More typing tests" className="flex flex-wrap gap-3 text-sm">
              {INDIC_ROUTES.filter((candidate) => candidate.path !== route.path).map((candidate) => (
                <Link key={candidate.path} to={candidate.path} className="forge-button-secondary">
                  {SEO_ROUTE_DATA[candidate.path]?.h1 ?? candidate.path}
                </Link>
              ))}
              <Link to="/typing-test" className="forge-button-secondary">
                English typing test
              </Link>
            </nav>
          </>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}
