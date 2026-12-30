import { useEffect, useRef } from 'react';
import { FORMULAS } from '@/domain/indic/analysis';
import type { ExamPreset } from '@/domain/indic/presets';
import type { MistakeKind, WordDiff } from '@/domain/indic/scoring';
import type { IndicTestResult } from './useIndicTest';

const KIND_LABEL: Record<MistakeKind, { en: string; hi: string }> = {
  omission: { en: 'Word left out', hi: 'शब्द छूटा' },
  substitution: { en: 'Wrong word', hi: 'गलत शब्द' },
  addition: { en: 'Extra word', hi: 'अतिरिक्त शब्द' },
  repetition: { en: 'Word repeated', hi: 'शब्द दोहराया' },
  incomplete: { en: 'Incomplete word', hi: 'अधूरा शब्द' },
  spacing: { en: 'Space missing or extra', hi: 'स्पेस की गलती' },
  punctuation: { en: 'Punctuation', hi: 'विराम चिह्न' },
  transposition: { en: 'Words swapped', hi: 'शब्द उलटे क्रम में' },
};

interface Props {
  result: IndicTestResult;
  preset: ExamPreset;
  fontStack: string;
  lang: string;
  onRetry: () => void;
  onNewPassage: () => void;
}

function Metric({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="stat-card" title={hint}>
      <div className="stat-label">{label}</div>
      <div className="mt-1 text-2xl font-semibold font-mono tabular-nums">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
    </div>
  );
}

function DiffWord({ diff }: { diff: WordDiff }) {
  if (diff.kind === 'match') return <span>{diff.expected} </span>;
  const label = KIND_LABEL[diff.kind];
  const tone = diff.weight === 1 ? 'bg-destructive/15 text-destructive' : 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
  return (
    <span className={`rounded px-1 ${tone}`} title={`${label.en} (${diff.weight === 1 ? 'full' : 'half'} mistake)`}>
      {diff.kind === 'addition' || diff.kind === 'repetition' ? <ins className="no-underline">{diff.typed}</ins> : null}
      {diff.kind === 'omission' ? <del>{diff.expected}</del> : null}
      {diff.kind !== 'addition' && diff.kind !== 'repetition' && diff.kind !== 'omission' ? (
        <>
          <del>{diff.expected}</del> → <span>{diff.typed}</span>
        </>
      ) : null}{' '}
    </span>
  );
}

export function IndicResults({ result, preset, fontStack, lang, onRetry, onNewPassage }: Props) {
  const { score, verdict } = result;
  const titleRef = useRef<HTMLHeadingElement>(null);
  // The typing box disappears when the test ends; move focus to the result so keyboard and
  // screen-reader users are not dropped at the top of the page.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  const mistakes = score.diffs.filter((diff) => diff.kind !== 'match');
  const banner =
    verdict.passed === null
      ? { tone: 'border-border', title: 'Practice result', text: 'Practice has no pass mark. Pick an exam preset to check against a real exam rule.' }
      : verdict.passed
        ? { tone: 'border-emerald-500/60', title: `Pass: ${preset.name}`, text: verdict.reason }
        : { tone: 'border-destructive/60', title: `Not yet: ${preset.name}`, text: verdict.reason };

  return (
    <section className="space-y-5" aria-labelledby="indic-result-title">
      <div className={`panel border-2 p-5 ${banner.tone}`}>
        <h2 id="indic-result-title" ref={titleRef} tabIndex={-1} className="text-xl font-semibold focus:outline-none">
          {banner.title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{banner.text}{preset.passMetric === 'rrb' ? ` ${FORMULAS.rrb.en}` : ''}</p>
        {score.minutes < 0.5 ? (
          <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">This test lasted under 30 seconds, so speed figures are not reliable yet. Type for at least a minute for a fair result.</p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Metric label="Net speed" value={`${score.netWpm} WPM`} hint="(words typed − mistakes) ÷ minutes" />
        <Metric label="Gross speed" value={`${score.grossWpm} WPM`} hint="Words typed ÷ minutes" />
        <Metric
          label="Key depressions"
          value={`${score.kdph.toLocaleString('en-IN')}/hr`}
          hint={`Keys that the text you submitted takes on this layout. For information only, every key you pressed, Backspace too: ${score.keyPressesPerHour.toLocaleString('en-IN')}/hr`}
        />
        <Metric label="Accuracy" value={`${score.accuracy}%`} hint="Correct share of words typed" />
        <Metric label="Mistakes" value={String(score.mistakes)} hint={`${score.fullMistakes} full + ${score.halfMistakes} half`} />
        <Metric label="Error rate" value={`${score.errorPercent}%`} hint={`Of ${score.attemptedPassageWords} passage words reached`} />
        <Metric label="Words typed" value={String(score.typedWords)} hint={`In ${score.minutes} min`} />
        <Metric label="Rules" value={preset.rules.id === 'practice' ? 'Practice' : 'SSC'} hint={preset.rules.name} />
      </div>

      <div className="flex flex-wrap gap-3">
        <button type="button" className="forge-button" onClick={onRetry}>
          Try the same passage again
        </button>
        <button type="button" className="forge-button-secondary" onClick={onNewPassage}>
          New passage
        </button>
      </div>

      <div className="panel p-5">
        <h3 className="text-lg font-medium">Your text, checked word by word</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Red is a full mistake, amber a half mistake. The list below names every mistake.
        </p>
        <p className="mt-3 text-lg leading-[2.1]" style={{ fontFamily: fontStack }} lang={lang}>
          {score.diffs.length === 0 ? <span className="text-muted-foreground">Nothing typed.</span> : score.diffs.map((diff, index) => <DiffWord key={index} diff={diff} />)}
        </p>
      </div>

      {mistakes.length > 0 ? (
        <div className="panel overflow-x-auto p-5">
          <h3 className="text-lg font-medium">Mistakes ({mistakes.length})</h3>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Type</th>
                <th className="py-2 pr-4 font-medium">Passage</th>
                <th className="py-2 pr-4 font-medium">You typed</th>
                <th className="py-2 font-medium">Counts as</th>
              </tr>
            </thead>
            <tbody>
              {mistakes.map((diff, index) => (
                <tr key={index} className="border-b border-border align-top">
                  <td className="py-2 pr-4">
                    {KIND_LABEL[diff.kind as MistakeKind].en}
                    {lang === 'hi' ? (
                      <span className="block text-xs text-muted-foreground" lang="hi">
                        {KIND_LABEL[diff.kind as MistakeKind].hi}
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-4" style={{ fontFamily: fontStack }} lang={lang}>
                    {diff.expected || '—'}
                  </td>
                  <td className="py-2 pr-4" style={{ fontFamily: fontStack }} lang={lang}>
                    {diff.typed || '—'}
                  </td>
                  <td className="py-2">{diff.weight === 1 ? 'Full mistake' : 'Half mistake'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </section>
  );
}
