import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { DrillPad, type DrillOutcome } from '@/components/hindi/DrillPad';
import { keyLabel } from '@/components/hindi/keyboard-model';
import { LazyAdSlot } from '@/components/ads/LazyAdSlot';
import { HindiHero, HindiLanding } from '@/components/hindi/HindiLanding';
import { alternatePath, formatNumber, localeFromPath, localPath, type HindiUiLocale } from '@/components/hindi/i18n';
import { landingCopy } from '@/components/hindi/landing';
import { layoutName } from '@/components/hindi/labels';
import { HINDI_LAYOUTS } from '@/components/hindi/setup-model';
import { PRO_OFFERED, useHindiPro } from '@/components/hindi/useEntitlement';
import { ProBadge, ProNote } from '@/components/hindi/ProNote';
import { loadProgress, saveProgress, type TutorProgress } from '@/components/hindi/tutor-store';
import { getLanguage, getLayout } from '@/domain/indic/layouts';
import { planKeystrokes } from '@/domain/indic/inverse';
import { addReviewWords, dueWords, LESSONS, lessonCharacters, lessonDrill, scheduleReview, weakKeyDrill } from '@/domain/indic/tutor';
import '@/components/hindi/hindi.css';

type Tab = 'lessons' | 'review' | 'helper';
const LAYOUT_KEY = 'sparowtype.hindi.tutor.layout';

const TEXT = {
  lessons: { en: 'Lessons', hi: 'पाठ' },
  review: { en: 'Review and weak keys', hi: 'दोहराव और कमज़ोर कुंजियाँ' },
  helper: { en: 'How do I type this?', hi: 'इसे कैसे टाइप करें?' },
  layout: { en: 'Layout', hi: 'लेआउट' },
  newKeys: { en: 'New characters', hi: 'नए अक्षर' },
  again: { en: 'Practise again', hi: 'फिर से अभ्यास करें' },
  nextLesson: { en: 'Next lesson', hi: 'अगला पाठ' },
  dueNone: { en: 'No words are due. Words you miss in tests and lessons come back here on a schedule.', hi: 'अभी कोई शब्द बाकी नहीं है। टेस्ट और पाठों में छूटे शब्द तय समय पर यहाँ लौटते हैं।' },
  weak: { en: 'Your weakest keys', hi: 'आपकी सबसे कमज़ोर कुंजियाँ' },
  weakDrill: { en: 'Drill my weak keys', hi: 'कमज़ोर कुंजियों का अभ्यास' },
  dueDrill: { en: 'Review due words', hi: 'बाकी शब्द दोहराएँ' },
  helperBody: { en: 'Paste or type Hindi in Unicode. You get the exact keys for the chosen layout, in the order an examiner expects.', hi: 'यूनिकोड में हिंदी चिपकाएँ या लिखें। चुने गए लेआउट की सही कुंजियाँ परीक्षा वाले क्रम में मिलेंगी।' },
  untypeable: { en: 'This layout has no key for', hi: 'इस लेआउट में कुंजी नहीं है:' },
  chart: { en: 'Printable keyboard charts', hi: 'प्रिंट करने योग्य कीबोर्ड चार्ट' },
  test: { en: 'Take a timed test', hi: 'समयबद्ध टेस्ट दें' },
} as const;

function useText(locale: HindiUiLocale) {
  return (id: keyof typeof TEXT) => TEXT[id][locale];
}

/** Hindi tutor (/hindi-typing): lesson path per layout, guided drills, spaced repetition and a key finder. */
export default function HindiTutorPage() {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const locale = localeFromPath(pathname);
  const tx = useText(locale);
  const copy = landingCopy('/hindi-typing', locale)!;
  const fontStack = getLanguage('hi').fontStack;
  const { pro, signedIn } = useHindiPro();

  const [layoutId, setLayoutId] = useState(() => {
    const wanted = params.get('layout') ?? (typeof window !== 'undefined' ? window.localStorage.getItem(LAYOUT_KEY) : null);
    return HINDI_LAYOUTS.some((layout) => layout.id === wanted) ? (wanted as string) : 'remington-gail';
  });
  const layout = getLayout(layoutId);
  const [tab, setTab] = useState<Tab>(params.get('words') ? 'review' : 'lessons');
  const [lessonIndex, setLessonIndex] = useState(0);
  const [seed, setSeed] = useState(1);
  const [progress, setProgress] = useState<TutorProgress>(() => (typeof window === 'undefined' ? { lessons: {}, keyErrors: {}, review: [] } : loadProgress()));
  const [outcome, setOutcome] = useState<DrillOutcome | null>(null);
  const [reviewWords, setReviewWords] = useState<string[] | null>(null);
  const [helperText, setHelperText] = useState('क्षेत्रीय कार्यालय में प्रशिक्षण');

  const update = useCallback((change: (current: TutorProgress) => TutorProgress) => {
    setProgress((current) => {
      const next = change(current);
      saveProgress(next);
      return next;
    });
  }, []);

  // Words sent from a test result join the review deck.
  // The result screen's "Open the drill" is free: those words are practised once here.
  const [oneOff, setOneOff] = useState(false);
  useEffect(() => {
    const words = params.get('words')?.split(/\s+/u).filter(Boolean).slice(0, 40);
    if (!words?.length) return;
    update((current) => ({ ...current, review: addReviewWords(current.review, words) }));
    setReviewWords(words);
    setOneOff(true);
  }, [params, update]);

  const firstLayout = useRef(layoutId);
  useEffect(() => {
    try {
      window.localStorage.setItem(LAYOUT_KEY, layoutId);
    } catch {
      // Not remembered.
    }
    // Switching layout starts the drill again; the first render keeps words sent from a result.
    if (firstLayout.current === layoutId) return;
    firstLayout.current = layoutId;
    setOutcome(null);
    setReviewWords(null);
    setOneOff(false);
  }, [layoutId]);

  // Without Pro on this site, the review is only there for the words that a result sends.
  const reviewOpen = pro || oneOff || PRO_OFFERED;
  const view: Tab = tab === 'review' && !reviewOpen ? 'lessons' : tab;

  const lesson = LESSONS[lessonIndex];
  const drill = useMemo(() => lessonDrill(layout, lessonIndex, 20, seed), [layout, lessonIndex, seed]);
  const lessonScores = progress.lessons[layout.id] ?? {};
  const keyErrors = progress.keyErrors[layout.id] ?? {};
  const weakest = Object.entries(keyErrors).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const due = dueWords(progress.review);

  const record = (result: DrillOutcome, lessonId?: string) => {
    setOutcome(result);
    update((current) => {
      const errors = { ...(current.keyErrors[layout.id] ?? {}) };
      for (const [key, count] of Object.entries(result.keyErrors)) errors[key] = (errors[key] ?? 0) + count;
      let review = addReviewWords(current.review, result.wrongWords);
      if (reviewWords) for (const word of reviewWords) review = scheduleReview(review, word, !result.wrongWords.includes(word));
      const lessons = { ...current.lessons };
      if (lessonId) lessons[layout.id] = { ...(lessons[layout.id] ?? {}), [lessonId]: Math.max(result.accuracy, lessons[layout.id]?.[lessonId] ?? 0) };
      return { lessons, keyErrors: { ...current.keyErrors, [layout.id]: errors }, review };
    });
  };

  const helperPlan = useMemo(
    () =>
      helperText
        .split(/\s+/u)
        .filter(Boolean)
        .slice(0, 30)
        .map((word) => ({ word, plan: planKeystrokes(layout, word) })),
    [helperText, layout],
  );

  return (
    <div className="forge-shell hx-page" data-locale={locale} lang={locale}>
      <Header />
      <main id="main-content" className="forge-main max-w-7xl space-y-8">
        <HindiHero copy={copy} locale={locale} alternate={alternatePath(pathname, locale === 'hi' ? 'en' : 'hi')} />

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted-foreground">{tx('layout')}</span>
          <div className="hx-segment" role="group" aria-label={tx('layout')}>
            {HINDI_LAYOUTS.map((candidate) => (
              <button key={candidate.id} type="button" aria-pressed={candidate.id === layout.id} onClick={() => setLayoutId(candidate.id)}>
                {layoutName(candidate, locale).replace(' (Mangal)', '')}
              </button>
            ))}
          </div>
        </div>

        <div className="hx-tabs" role="tablist">
          {(['lessons', 'review', 'helper'] as const).filter((id) => id !== 'review' || reviewOpen).map((id) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setTab(id)}>
              {tx(id)}
              {id === 'review' && due.length ? ` (${due.length})` : ''}
              {id === 'review' && !pro && PRO_OFFERED ? <> <ProBadge locale={locale} /></> : null}
            </button>
          ))}
        </div>

        {view === 'lessons' ? (
          <div className="hx-tutor">
            <nav className="hx-path" aria-label={tx('lessons')}>
              {LESSONS.map((candidate, index) => {
                const best = lessonScores[candidate.id];
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    aria-current={index === lessonIndex ? 'step' : undefined}
                    onClick={() => {
                      setLessonIndex(index);
                      setOutcome(null);
                      setReviewWords(null);
                    }}
                  >
                    <span className="hx-step-num" data-done={best !== undefined && best >= 90}>
                      {index + 1}
                    </span>
                    <span>
                      {candidate[locale]}
                      <small>{lessonCharacters(layout, candidate).slice(0, 8).join(' ')}</small>
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">{best !== undefined ? `${Math.round(best)}%` : ''}</span>
                  </button>
                );
              })}
            </nav>
            <section className="hx-card space-y-4" aria-labelledby="hx-lesson-title">
              <header>
                <h2 id="hx-lesson-title">
                  {lessonIndex + 1}. {lesson[locale]}
                </h2>
                <span className="text-xs text-muted-foreground">{layoutName(layout, locale)}</span>
              </header>
              {lesson.codes.length ? (
                <p className="text-sm text-muted-foreground">
                  {tx('newKeys')}:{' '}
                  <span className="hx-dev text-lg text-foreground" lang="hi">
                    {lessonCharacters(layout, lesson).join('  ')}
                  </span>
                </p>
              ) : null}
              {outcome ? (
                <DrillSummary
                  locale={locale}
                  outcome={outcome}
                  onAgain={() => {
                    setSeed((value) => value + 1);
                    setOutcome(null);
                  }}
                  onNext={
                    lessonIndex + 1 < LESSONS.length
                      ? () => {
                          setLessonIndex(lessonIndex + 1);
                          setOutcome(null);
                        }
                      : undefined
                  }
                />
              ) : (
                <DrillPad key={`${layout.id}-${lessonIndex}-${seed}`} locale={locale} layout={layout} words={drill} fontStack={fontStack} onDone={(result) => record(result, lesson.id)} />
              )}
            </section>
          </div>
        ) : null}

        {view === 'review' && !pro && !oneOff ? (
          <section className="hx-card space-y-3">
            <ProNote feature="review-deck" locale={locale} signedIn={signedIn} />
            <ProNote feature="weak-key-drill" locale={locale} signedIn={signedIn} />
            <p className="text-sm text-muted-foreground">
              {locale === 'hi'
                ? `आपके ${progress.review.length} छूटे शब्द और कमज़ोर कुंजियाँ इसी ब्राउज़र में सहेजे जा रहे हैं।`
                : `Your ${progress.review.length} missed words and weak keys are being saved in this browser.`}
            </p>
          </section>
        ) : null}
        {view === 'review' && (pro || oneOff) ? (
          <section className="hx-card space-y-4">
            {reviewWords && !outcome ? (
              <DrillPad key={reviewWords.join(' ')} locale={locale} layout={layout} words={reviewWords} fontStack={fontStack} onDone={(result) => record(result)} />
            ) : (
              <>
                {outcome ? (
                  <DrillSummary
                    locale={locale}
                    outcome={outcome}
                    onAgain={() => {
                      setOutcome(null);
                      setReviewWords(null);
                      setOneOff(false);
                    }}
                  />
                ) : null}
                <div className="hx-grid-2">
                  <div>
                    <h2 className="text-lg font-semibold">{tx('dueDrill')}</h2>
                    {due.length ? (
                      <>
                        <div className="hx-chips" lang="hi" style={{ fontFamily: fontStack }}>
                          {due.map((word) => (
                            <span key={word}>{word}</span>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="forge-button mt-4"
                          onClick={() => {
                            setOutcome(null);
                            setReviewWords(due);
                          }}
                        >
                          {tx('dueDrill')}
                        </button>
                      </>
                    ) : (
                      <p className="mt-2 text-sm text-muted-foreground">{tx('dueNone')}</p>
                    )}
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold">{tx('weak')}</h2>
                    {weakest.length ? (
                      <>
                        <div className="hx-keys">
                          {weakest.map(([key, count]) => (
                            <div key={key}>
                              <kbd>{keyLabel(key)}</kbd>
                              <span className="hx-dev text-lg" lang="hi">
                                {layout.keymap[key] ?? ''}
                              </span>
                              <span className="ml-auto font-mono text-sm text-muted-foreground">{formatNumber(count)}×</span>
                            </div>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="forge-button-secondary mt-4"
                          onClick={() => {
                            setOutcome(null);
                            setReviewWords(weakKeyDrill(layout, keyErrors, 20, Date.now() % 100_000));
                          }}
                        >
                          {tx('weakDrill')}
                        </button>
                      </>
                    ) : (
                      <p className="mt-2 text-sm text-muted-foreground">{tx('dueNone')}</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </section>
        ) : null}

        {view === 'helper' ? (
          <section className="hx-card" aria-labelledby="hx-helper-title">
            <h2 id="hx-helper-title" className="text-lg font-semibold">
              {tx('helper')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{tx('helperBody')}</p>
            <textarea
              className="forge-input mt-3 min-h-24 text-lg"
              lang="hi"
              style={{ fontFamily: fontStack }}
              value={helperText}
              onChange={(event) => setHelperText(event.target.value)}
              aria-label={tx('helper')}
            />
            <div className="hx-keys">
              {helperPlan.map(({ word, plan }, index) => (
                <div key={`${word}-${index}`}>
                  <strong lang="hi" style={{ fontFamily: fontStack }}>
                    {word}
                  </strong>
                  {plan.keys.map((key, position) => (
                    <kbd key={position}>{keyLabel(key)}</kbd>
                  ))}
                  {plan.untypeable.length ? (
                    <span className="text-sm" style={{ color: 'hsl(var(--destructive))' }}>
                      {tx('untypeable')} {plan.untypeable.join(' ')}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Link className="forge-button-secondary" to={localPath('/hindi-keyboard-chart', locale)}>
            {tx('chart')}
          </Link>
          <Link className="forge-button-secondary" to={localPath('/hindi-typing-test', locale)}>
            {tx('test')}
          </Link>
        </div>

        <LazyAdSlot placement="inContent" />
        <HindiLanding copy={copy} locale={locale} path="/hindi-typing" />
      </main>
      <Footer />
    </div>
  );
}

function DrillSummary({ locale, outcome, onAgain, onNext }: { locale: HindiUiLocale; outcome: DrillOutcome; onAgain: () => void; onNext?: () => void }) {
  const tx = useText(locale);
  return (
    <div className="space-y-4" role="status">
      <dl className="hx-metrics">
        <div className="hx-metric">
          <dt>{locale === 'hi' ? 'शुद्धता' : 'Accuracy'}</dt>
          <dd>{formatNumber(outcome.accuracy, 1)}%</dd>
        </div>
        <div className="hx-metric">
          <dt>{locale === 'hi' ? 'सही शब्द / मिनट' : 'Correct words / min'}</dt>
          <dd>{formatNumber(outcome.wpm, 1)}</dd>
        </div>
        <div className="hx-metric">
          <dt>{locale === 'hi' ? 'सही शब्द' : 'Correct words'}</dt>
          <dd>
            {outcome.correct}/{outcome.words}
          </dd>
        </div>
        <div className="hx-metric">
          <dt>{locale === 'hi' ? 'दोहराव में जुड़े' : 'Added to review'}</dt>
          <dd>{outcome.wrongWords.length}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="forge-button-secondary" onClick={onAgain}>
          {tx('again')}
        </button>
        {onNext ? (
          <button type="button" className="forge-button" onClick={onNext}>
            {tx('nextLesson')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
