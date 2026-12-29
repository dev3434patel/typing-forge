import { useMemo, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { SessionResult } from '@/lib/typing-core/types';
import { sessionInsights } from '@/domain/analytics/session-insights';
import { FINGER_NAMES } from '@/domain/training/finger-map';
import { replaySession } from '@/lib/typing-core/metrics';
import { MeasuredKeyboard } from './MeasuredKeyboard';
import { FingerAccuracyChart } from './FingerAccuracyChart';
import { HandMotionPanel } from './HandMotionPanel';

function BurstTimeline({ result }: { result: SessionResult }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const samples = useMemo(() => replaySession(result.configuration, result.events, result.elapsedMs, { targetText: result.targetText, issuedTargetSegments: result.issuedTargetSegments, pauseIntervals: result.pauseIntervals, finiteFinal: !['time', 'race', 'zen'].includes(result.configuration.mode) }).timeSeries, [result]);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, 1000, 72);
    const maximum = Math.max(1, ...samples.map(item => item.localWpm));
    const color = getComputedStyle(document.documentElement).getPropertyValue('--forge-accent').trim() || '#283895';
    samples.forEach((sample, index) => {
      context.fillStyle = color;
      context.globalAlpha = .2 + .8 * sample.localWpm / maximum;
      context.fillRect(index * 1000 / samples.length, 0, Math.max(1, 1000 / samples.length - 2), 72);
    });
    context.globalAlpha = 1;
  }, [samples]);
  return <div><h3 className="font-medium">Your rhythm</h3><p className="text-xs text-muted-foreground mt-2">Each block is a short part of your test. The brighter the block, the faster you typed there.</p><canvas ref={canvas} width={1000} height={72} className="w-full h-12 mt-4 rounded" role="img" aria-label="Your typing speed over the test. The exact numbers are in the table below." /><details className="mt-3"><summary className="min-h-11 flex items-center cursor-pointer text-sm">Show the numbers</summary><div className="overflow-x-auto"><table className="w-full text-sm text-left"><caption className="sr-only">Your speed in each part of the test</caption><thead><tr>{['Until', 'Length', 'Speed', 'Wrong keys'].map(label => <th className="p-2" scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{samples.map(sample => <tr key={sample.offsetMs}><td className="p-2">{sample.seconds.toFixed(1)}s</td><td>{sample.bucketDurationMs}ms</td><td>{sample.localWpm.toFixed(1)}</td><td>{sample.errors}</td></tr>)}</tbody></table></div></details></div>;
}
export function SessionInsightsPanel({ result }: { result: SessionResult }) {
  const insight = useMemo(() => sessionInsights(result), [result]);
  if (!insight) return <p role="status" className="text-sm text-muted-foreground">The single keys of this test are not saved any more. Your result stays.</p>;
  const labels = { transposition: 'Two letters swapped', omission: 'Letter left out', substitution: 'Wrong letter', extra: 'Extra letter', 'finger-slip': 'Key beside the right one' };
  return <section className="panel p-5 sm:p-7 space-y-6" aria-label="What this test shows">
    <div><p className="eyebrow">What to practise next</p><h2 className="text-xl font-semibold mt-2">Your next useful step</h2><p className="text-sm text-muted-foreground mt-2">{insight.nextAction.reason}</p><Link className="forge-button mt-4" to={insight.nextAction.href}>{insight.nextAction.keys.length ? `Practise ${insight.nextAction.keys.join(' · ')}` : 'Start a deliberate practice'}</Link></div>
    <BurstTimeline result={result} />
    <HandMotionPanel result={result} />
    <div><h3 className="font-medium">Mistakes left in the text</h3><p className="text-xs text-muted-foreground mt-2">What went wrong in the words as you left them. Mistakes you corrected are not here, but they count in your accuracy. This does not change your score.</p><dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">{Object.entries(insight.errors).map(([kind, count]) => <div className="rounded-lg bg-muted/30 p-3" key={kind}><dt className="text-xs text-muted-foreground">{labels[kind as keyof typeof labels]}</dt><dd className="font-mono text-xl mt-1">{count}</dd></div>)}</dl>{insight.truncatedWords > 0 && <p className="text-xs mt-2">{insight.truncatedWords} very long words were checked only up to their 256th letter.</p>}</div>
    <details><summary className="min-h-11 flex items-center cursor-pointer font-medium">Keys, fingers and letter pairs</summary><p className="text-xs text-muted-foreground my-3">Accuracy counts every key you pressed, also mistakes you corrected. The time is the usual time from one right key to the next, without pauses. Fingers are the ones your keyboard layout gives to each key; the page cannot see your hands.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Every key of this test</caption><thead><tr>{['Key', 'Times typed', 'Accuracy', 'Usual time'].map(label => <th scope="col" className="p-2" key={label}>{label}</th>)}</tr></thead><tbody>{insight.keys.map(key => <tr key={key.key}><th className="p-2 font-mono" scope="row">{key.key === ' ' ? 'Space' : key.key === '\n' ? 'Enter' : key.key === '\t' ? 'Tab' : key.key}</th><td>{key.n}</td><td>{key.accuracy.toFixed(1)}%</td><td>{key.speedMs === null ? 'Not measured' : `${key.speedMs.toFixed(0)}ms (${key.latencySamples})`}</td></tr>)}</tbody></table></div>
      <MeasuredKeyboard keys={insight.keys} layout={result.configuration.keyboardLayout ?? 'qwerty'} language={result.configuration.language ?? 'en'} />
      <FingerAccuracyChart fingers={insight.fingers} />
      <div className="mt-5 space-y-3" role="group" aria-label="Accuracy by finger">{insight.fingers.map(finger => <div key={finger.finger}><label className="text-xs flex justify-between" htmlFor={`finger-${result.clientSessionId}-${finger.finger}`}><span>{FINGER_NAMES[finger.finger]}</span><span>{finger.accuracy.toFixed(1)}% · {finger.n} keys</span></label><progress id={`finger-${result.clientSessionId}-${finger.finger}`} className="w-full accent-primary" max={100} value={finger.accuracy} /></div>)}</div>
      <div className="overflow-x-auto mt-5"><table className="w-full text-left text-sm"><caption className="text-left text-xs text-muted-foreground mb-2">Your weakest letter pairs. A pair needs to be typed 20 times before it says much.</caption><thead><tr><th scope="col" className="p-2">Pair</th><th scope="col">Times typed</th><th scope="col">Accuracy</th></tr></thead><tbody>{insight.bigrams.slice(0, 10).map(pair => <tr key={pair.key}><th scope="row" className="p-2 font-mono">{pair.key}</th><td>{pair.n}</td><td>{(pair.smoothedAccuracy * 100).toFixed(1)}%</td></tr>)}</tbody></table></div>
    </details>
  </section>;
}
