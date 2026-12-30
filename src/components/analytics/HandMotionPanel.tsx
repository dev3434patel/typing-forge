import { useMemo } from 'react';
import type { SessionResult } from '@/lib/typing-core/types';
import { computeKeystrokeDynamics, type Transition } from '@/domain/metrics/keystroke-dynamics';

const TRANSITION_LABELS: Record<Transition, string> = {
  'same-finger': 'Same finger',
  'same-hand': 'Same hand',
  'alternate-hand': 'Hand to hand',
};
const ms = (value: number) => `${Math.round(value)} ms`;
const pairLabel = (pair: string) => [...pair].map(unit => (unit === ' ' ? '␣' : unit)).join(' → ');

/** Plain-language keystroke dynamics. Descriptive only: it never changes the score. */
export function HandMotionPanel({ result }: { result: SessionResult }) {
  const dynamics = useMemo(() => computeKeystrokeDynamics(result.keyTimings, {
    pauseIntervals: result.pauseIntervals,
    layout: result.configuration.keyboardLayout ?? 'qwerty',
    language: result.configuration.language ?? 'en',
  }), [result]);
  if (!dynamics || dynamics.presses < 10) {
    return <div><h3 className="font-medium">Hand motion</h3><p className="text-sm text-muted-foreground mt-2">From your next test on a real keyboard you see here how your keys go down and up.</p></div>;
  }
  const fit = dynamics.iki?.fit ?? null;
  const hesitationHeavy = fit !== null && fit.tau > 0.5 * fit.mu;
  const tiles: Array<{ label: string; value: string; note: string }> = [];
  if (dynamics.rollover) tiles.push({ label: 'Rollover', value: `${Math.round(dynamics.rollover.ratio * 100)}%`, note: 'Next key pressed before the last one is released. In a study of 136 million key presses, the fastest 10% averaged about 50%, the slowest about 8%.' });
  if (dynamics.dwell) tiles.push({ label: 'Key hold', value: ms(dynamics.dwell.median), note: 'The usual time that a key stays down.' });
  if (dynamics.flight) tiles.push({ label: 'Gap between keys', value: ms(dynamics.flight.median), note: 'The usual time from letting one key go to pressing the next. Below zero means that the next key went down first.' });
  if (dynamics.iki) tiles.push({ label: 'Key to key', value: ms(dynamics.iki.median), note: `Median of ${dynamics.iki.n} intervals; 90% were under ${ms(dynamics.iki.p90)}.` });
  const transitions = (Object.keys(TRANSITION_LABELS) as Transition[]).filter(name => dynamics.transitions[name]);
  return <div className="space-y-4">
    <div><h3 className="font-medium">Hand motion</h3><p className="text-xs text-muted-foreground mt-2">From key press and release times. These describe how your hands moved; they never change your score.</p></div>
    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">{tiles.map(tile => <div className="rounded-lg bg-muted/30 p-3" key={tile.label}><dt className="text-xs text-muted-foreground">{tile.label}</dt><dd className="font-mono text-xl mt-1">{tile.value}</dd><dd className="text-xs text-muted-foreground mt-1">{tile.note}</dd></div>)}</dl>
    {fit && <p className="text-sm">
      Your steady key-to-key time is about <strong>{ms(fit.mu)}</strong> (±{ms(fit.sigma)}), with hesitations adding <strong>{ms(fit.tau)}</strong> on average. {hesitationHeavy ? 'Most lost time is hesitation, not finger speed: practise reading one word ahead.' : 'Finger speed sets your pace; hesitations are small.'}
    </p>}
    {transitions.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="text-left text-xs text-muted-foreground mb-2">Time from key to key, by finger</caption><thead><tr><th scope="col" className="p-2">Movement</th><th scope="col">Median</th><th scope="col">Transitions</th></tr></thead><tbody>{transitions.map(name => <tr key={name}><th scope="row" className="p-2">{TRANSITION_LABELS[name]}</th><td>{ms(dynamics.transitions[name]!.median)}</td><td>{dynamics.transitions[name]!.n}</td></tr>)}</tbody></table></div>}
    {dynamics.bigrams.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="text-left text-xs text-muted-foreground mb-2">Slowest letter pairs this run (3 or more times)</caption><thead><tr><th scope="col" className="p-2">Pair</th><th scope="col">Median</th><th scope="col">Slow end (90%)</th><th scope="col">Times</th></tr></thead><tbody>{dynamics.bigrams.slice(0, 5).map(pair => <tr key={pair.pair}><th scope="row" className="p-2 font-mono">{pairLabel(pair.pair)}</th><td>{ms(pair.median)}</td><td>{ms(pair.p90)}</td><td>{pair.n}</td></tr>)}</tbody></table></div>}
  </div>;
}
