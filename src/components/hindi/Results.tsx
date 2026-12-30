import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { analyseResult, explainDiff, FORMULAS, patternLabel, type ErrorPattern } from '@/domain/indic/analysis';
import { checkCertificateEligibility } from '@/domain/indic/certificate-rules';
import { scoreBand, type ExamPreset } from '@/domain/indic/presets';
import type { WordDiff } from '@/domain/indic/scoring';
import type { IndicLayout } from '@/domain/indic/types';
import { formatNumber, formatSpeed, localPath, t, type HindiStringId, type HindiUiLocale } from './i18n';
import { KeyboardView } from './KeyboardView';
import { LeaderboardPanel } from './LeaderboardPanel';
import { isBackendConfigured } from '@/services/php-api';
import { countMistakes, KIND_LABEL, layoutName, PATTERN_SHORT, presetName, verdictReason } from './labels';
import { downloadResultImage } from './result-image';
import type { ResolvedPassage } from './setup-model';
import type { HindiExamResult } from './useHindiExam';

interface Props {
  locale: HindiUiLocale;
  layout: IndicLayout;
  preset: ExamPreset;
  passage: ResolvedPassage;
  result: HindiExamResult;
  fontStack: string;
  recordId: string | null;
  personalBest: boolean;
  onRetry: () => void;
  onNewPassage: () => void;
  onChangeSetup: () => void;
}

interface Metric {
  id: HindiStringId;
  value: string;
  formula?: keyof typeof FORMULAS;
}

/** Result screen: verdict, metrics with their formulas, word-by-word check, key heatmap and drills. */
export function Results({ locale, layout, preset, passage, result, fontStack, recordId, personalBest, onRetry, onNewPassage, onChangeSetup }: Props) {
  const tr = (id: HindiStringId) => t(id, locale);
  const { score, verdict } = result;
  const analysis = useMemo(() => analyseResult(layout, score.diffs), [layout, score.diffs]);
  const [selected, setSelected] = useState<number | null>(null);
  const mistakes = score.diffs.map((diff, index) => ({ diff, index })).filter(({ diff }) => diff.kind !== 'match');
  const band = scoreBand(preset, score.netWpm);
  const railway = preset.passMetric === 'rrb';
  const hero = preset.passMetric === 'kdph' ? ['KDPH', formatNumber(score.kdph)] : [`${tr(railway ? 'rrbSpeed' : 'netWpm')} (WPM)`, formatSpeed(railway ? verdict.measured : score.netWpm)];
  const eligibility = checkCertificateEligibility({ duration_seconds: Math.round(result.elapsedMs / 1000), net_wpm: score.netWpm, accuracy: score.accuracy });
  const patterns = (Object.entries(analysis.patterns) as [ErrorPattern, number][]).filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1]);
  const maxPattern = Math.max(1, ...patterns.map(([, count]) => count));
  const heatKeys = Object.values(analysis.keys).some((stat) => stat.errors > 0);
  const title = verdict.passed === null ? tr('practiceDone') : verdict.passed ? tr('passed') : tr('failed');

  const metrics: Metric[] = [
    { id: 'netWpm', value: formatSpeed(score.netWpm), formula: 'netWpm' },
    { id: 'grossWpm', value: formatSpeed(score.grossWpm), formula: 'grossWpm' },
    { id: 'accuracy', value: `${formatNumber(score.accuracy, 1)}%`, formula: 'accuracy' },
    { id: 'errorPercent', value: `${formatNumber(score.errorPercent, 2)}%`, formula: 'errorPercent' },
    { id: 'kdph', value: formatNumber(score.kdph), formula: 'kdph' },
    { id: 'fullMistakes', value: formatNumber(score.fullMistakes), formula: 'mistakes' },
    { id: 'halfMistakes', value: formatNumber(score.halfMistakes), formula: 'mistakes' },
    { id: 'wordsTyped', value: formatNumber(score.typedWords) },
  ];

  const share = () =>
    downloadResultImage({
      locale,
      title,
      exam: presetName(preset, locale),
      layout: layoutName(layout, locale),
      note: railway ? `${tr('rrbSpeed')}: ${formatSpeed(verdict.measured)} WPM` : undefined,
      netWpm: score.netWpm,
      accuracy: score.accuracy,
      kdph: score.kdph,
      minutes: result.elapsedMs / 60_000,
      passed: verdict.passed,
    });

  return (
    <div className="space-y-6">
      <section className="hx-verdict" data-passed={verdict.passed === null ? undefined : String(verdict.passed)} aria-live="polite">
        <div>
          <p className="hx-verdict-label">
            {tr('result')} · {presetName(preset, locale)} · {layoutName(layout, locale)}
          </p>
          <h2 className="hx-verdict-title">{title}</h2>
          <p className="hx-verdict-reason">{verdictReason(preset, verdict.measured, score.errorPercent, verdict.passed, locale)}</p>
          {railway ? <p className="mt-2 max-w-prose text-sm text-muted-foreground">{FORMULAS.rrb[locale]}</p> : null}
          {personalBest ? <p className="mt-3 hx-badge">{tr('personalBest')}</p> : null}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" className="forge-button" onClick={onRetry}>
              {tr('tryAgain')}
            </button>
            <button type="button" className="forge-button-secondary" onClick={onNewPassage}>
              {tr('newPassage')}
            </button>
            <button type="button" className="forge-button-secondary" onClick={onChangeSetup}>
              {tr('changeSetup')}
            </button>
            <button type="button" className="forge-button-secondary" onClick={share}>
              {tr('shareImage')}
            </button>
          </div>
        </div>
        <div className="hx-hero-metric">
          <strong>{hero[1]}</strong>
          <span>{hero[0]}</span>
        </div>
      </section>

      <dl className="hx-metrics">
        {metrics.map((metric) => (
          <div key={metric.id} className="hx-metric">
            <dt>
              <span>{tr(metric.id)}</span>
              {metric.formula ? (
                <details>
                  <summary aria-label={tr('howCalculated')}>?</summary>
                  <p>{FORMULAS[metric.formula][locale]}</p>
                </details>
              ) : null}
            </dt>
            <dd>{metric.value}</dd>
          </div>
        ))}
      </dl>

      {band ? (
        <section className="hx-card">
          <header>
            <h2>{tr('scoreBand')}</h2>
            <span className="font-mono text-2xl font-semibold">{band.score}%</span>
          </header>
          <p className="mt-2 text-sm text-muted-foreground">
            {locale === 'hi'
              ? `${band.above ? `${band.above} से ऊपर` : `${band.min}–${band.max}`} शुद्ध WPM की श्रेणी। सीपीसीटी में कम से कम 20 शुद्ध WPM पर अंक मिलते हैं।`
              : `Band ${band.above ? `above ${band.above}` : `${band.min}–${band.max}`} net WPM. CPCT awards marks from 20 net WPM.`}
          </p>
        </section>
      ) : null}

      <section className="hx-card" aria-labelledby="hx-diff-title">
        <header>
          <h2 id="hx-diff-title">{tr('diffTitle')}</h2>
          <span className="hx-legend text-xs text-muted-foreground"><b>{tr('diffFull')}</b> · <b>{tr('diffHalf')}</b> · {tr('diffLegend')}</span>
        </header>
        {mistakes.length === 0 ? (
          <p className="mt-3 text-sm" style={{ color: 'hsl(var(--ui-success))' }}>
            {tr('noMistakes')}
          </p>
        ) : null}
        <p className="hx-diff" lang="hi" style={{ fontFamily: fontStack }}>
          {score.diffs.map((diff, index) => (
            <DiffWord key={index} diff={diff} selected={selected === index} onSelect={() => setSelected(selected === index ? null : index)} />
          ))}
        </p>
        {selected !== null && score.diffs[selected] ? (
          <p className="hx-explain" role="status">
            <strong>{KIND_LABEL[score.diffs[selected].kind as keyof typeof KIND_LABEL]?.[locale]}</strong> · {explainDiff(score.diffs[selected], locale)}
          </p>
        ) : null}
      </section>

      <div className="hx-grid-2">
        <section className="hx-card" aria-labelledby="hx-heat-title">
          <header>
            <h2 id="hx-heat-title">{tr('heatmapTitle')}</h2>
            <span className="text-xs text-muted-foreground">{layoutName(layout, locale)}</span>
          </header>
          <div className="hk-scroll mt-4" tabIndex={0} role="region" aria-label={tr('heatmapTitle')}>
            <KeyboardView layout={layout} heat={analysis.keys} compact label={tr('heatmapTitle')} fontStack={fontStack} />
          </div>
          {!heatKeys ? <p className="mt-3 text-sm text-muted-foreground">{tr(mistakes.length ? 'noKeyMistakes' : 'noMistakes')}</p> : null}
        </section>
        <section className="hx-card" aria-labelledby="hx-patterns-title">
          <h2 id="hx-patterns-title">{tr('patternsTitle')}</h2>
          {patterns.length ? (
            <div className="hx-bars">
              {patterns.map(([pattern, count]) => (
                <div className="hx-bar" key={pattern} title={patternLabel(pattern, locale)}>
                  <span>{PATTERN_SHORT[pattern][locale]}</span>
                  <span>
                    <i style={{ width: `${(count / maxPattern) * 100}%` }} />
                  </span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">{locale === 'hi' ? 'कोई देवनागरी चूक नहीं मिली।' : 'No Devanagari slips found.'}</p>
          )}
          {analysis.problemWords.length ? (
            <>
              <h3 className="mt-6 text-sm font-semibold">{tr('drillWords')}</h3>
              <div className="hx-chips" lang="hi" style={{ fontFamily: fontStack }}>
                {analysis.problemWords.slice(0, 24).map((word) => (
                  <span key={word}>{word}</span>
                ))}
              </div>
              <Link
                className="forge-button-secondary mt-4"
                to={`${localPath('/hindi-typing', locale)}?layout=${encodeURIComponent(layout.id)}&words=${encodeURIComponent(analysis.problemWords.slice(0, 24).join(' '))}`}
              >
                {tr('openTutor')}
              </Link>
            </>
          ) : null}
        </section>
      </div>

      {mistakes.length ? (
        <section className="hx-card" aria-labelledby="hx-list-title">
          <header>
            <h2 id="hx-list-title">{tr('mistakesList')}</h2>
            <span className="text-xs text-muted-foreground">
              {countMistakes(score.fullMistakes, 'full', locale)} · {countMistakes(score.halfMistakes, 'half', locale)}
            </span>
          </header>
          <ol className="hx-mistakes">
            {mistakes.map(({ diff, index }) => (
              <li key={index}>
                <span className="hx-dev" lang="hi">
                  {diff.expected || '—'}
                </span>
                <span className="hx-dev" lang="hi" style={{ color: diff.weight === 1 ? 'var(--hx-bad)' : 'var(--hx-half)' }}>
                  {diff.typed || '—'}
                </span>
                <span className="text-muted-foreground">
                  <strong className="text-foreground">{KIND_LABEL[diff.kind as keyof typeof KIND_LABEL][locale]}</strong> ({diff.weight === 1 ? '1' : '½'}) · {explainDiff(diff, locale)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {isBackendConfigured && preset.id !== 'custom' ? <LeaderboardPanel locale={locale} preset={preset} layout={layout} result={result} /> : null}

      <section className="hx-card" aria-labelledby="hx-cert-title">
        <header>
          <h2 id="hx-cert-title">{tr('certificate')}</h2>
        </header>
        {eligibility.ok && recordId ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              {locale === 'hi'
                ? `यह परिणाम प्रमाणपत्र के योग्य है।${isBackendConfigured ? ' प्रमाणपत्र पर क्यूआर कोड होगा, जिससे कोई भी इसे जाँच सकता है।' : ' अपना नाम लिखिए और इसे पीडीएफ या चित्र के रूप में डाउनलोड कीजिए।'}`
                : `This result qualifies.${isBackendConfigured ? ' The certificate carries a QR code anyone can scan to check it.' : ' Add your name and download it as a PDF or a picture.'}`}
            </p>
            <Link className="forge-button mt-4" to={`${localPath('/hindi-typing-certificate', locale)}?result=${encodeURIComponent(recordId)}`}>
              {tr('certificate')}
            </Link>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{tr('certificateNeeds')}</p>
        )}
        <p className="mt-3 hx-note">
          {locale === 'hi' ? `अनुच्छेद: ${passage.title}` : `Passage: ${passage.title}`}
        </p>
      </section>
    </div>
  );
}

function DiffWord({ diff, selected, onSelect }: { diff: WordDiff; selected: boolean; onSelect: () => void }) {
  if (diff.kind === 'match') return <span>{diff.expected} </span>;
  const shown = diff.kind === 'addition' || diff.kind === 'repetition' ? `+${diff.typed}` : diff.expected;
  return (
    <>
      <button type="button" data-weight={String(diff.weight)} data-kind={diff.kind} aria-pressed={selected} onClick={onSelect}>
        {shown}
        {diff.kind === 'substitution' || diff.kind === 'incomplete' || diff.kind === 'spacing' || diff.kind === 'punctuation' ? <ins>({diff.typed})</ins> : null}
      </button>{' '}
    </>
  );
}
