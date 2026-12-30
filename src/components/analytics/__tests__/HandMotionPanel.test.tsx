import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SessionController, type KeyTiming } from '@/lib/typing-core';
import { HandMotionPanel } from '../HandMotionPanel';

function finishedRun(timings: Array<[string, string, number, number]>) {
  const controller = new SessionController({ clientSessionId: 'hand-1', mode: 'words', initialTarget: 'the the the the' }, { now: () => 0, wallNow: () => 1_700_000_000_000 });
  for (const [code, key, down, up] of timings) { controller.recordKeyDown(code, key, down); controller.recordKeyUp(code, up); }
  controller.input({ type: 'insert', text: 'the the the the' }, 0);
  return controller.result!;
}

describe('HandMotionPanel', () => {
  it('explains that older runs have no key timing', () => {
    const controller = new SessionController({ clientSessionId: 'hand-0', mode: 'words', initialTarget: 'a' }, { now: () => 0, wallNow: () => 1 });
    controller.input({ type: 'insert', text: 'a' }, 0);
    expect(renderToStaticMarkup(<HandMotionPanel result={controller.result!} />)).toContain('From your next test on a real keyboard');
  });
  it('shows rollover, hold time and slow pairs in plain language', () => {
    const timings: KeyTiming[] = [];
    let t = -900;
    for (let i = 0; i < 4; i++) for (const [code, key] of [['KeyT', 't'], ['KeyH', 'h'], ['KeyE', 'e'], ['Space', ' ']]) { timings.push([code, key, t, t + 80]); t += 60; }
    const html = renderToStaticMarkup(<HandMotionPanel result={finishedRun(timings as Array<[string, string, number, number]>)} />);
    expect(html).toContain('Rollover');
    expect(html).toContain('>100%<');
    expect(html).toContain('>80 ms<');
    expect(html).toContain('t → h');
  });
});
