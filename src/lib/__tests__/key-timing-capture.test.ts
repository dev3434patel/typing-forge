import { describe, expect, it } from 'vitest';
import { SessionController } from '@/lib/typing-core';
import { captureKeyDown, captureKeyUp, eventInstant, MAX_EVENT_STAMP_AGE_MS, PendingKeyStamp } from '@/lib/key-timing-capture';

function controllerAt(start: number) {
  let now = start;
  const controller = new SessionController({ clientSessionId: 'keys-1', mode: 'words', initialTarget: 'ab' }, { now: () => now, wallNow: () => 1_700_000_000_000 + now });
  return { controller, set: (value: number) => { now = value; } };
}

describe('eventInstant', () => {
  it('uses the browser stamp when it is recent and ordered', () => {
    const { controller } = controllerAt(1000);
    expect(eventInstant(controller, 990, 1000)).toBe(990);
  });
  it('rejects future, stale and invalid stamps', () => {
    const { controller } = controllerAt(1000);
    expect(eventInstant(controller, 1001, 1000)).toBeUndefined();
    expect(eventInstant(controller, 1000 - MAX_EVENT_STAMP_AGE_MS - 1, 1000)).toBeUndefined();
    expect(eventInstant(controller, Number.NaN, 1000)).toBeUndefined();
    expect(eventInstant(controller, null, 1000)).toBeUndefined();
  });
  it('never moves time backwards past the last reading', () => {
    const { controller } = controllerAt(1000);
    controller.snapshot(); // reads 1000
    expect(eventInstant(controller, 980, 1010)).toBe(1000);
  });
});

describe('key timing log', () => {
  it('records presses and releases relative to the session start without changing scoring', () => {
    const { controller, set } = controllerAt(5000);
    captureKeyDown(controller, { code: 'KeyA', key: 'a', timeStamp: 5000 });
    captureKeyDown(controller, { code: 'KeyA', key: 'a', timeStamp: 5010, repeat: true });
    controller.input({ type: 'insert', text: 'a' }, 5002);
    captureKeyDown(controller, { code: 'KeyB', key: 'b', timeStamp: 5080 });
    captureKeyUp(controller, { code: 'KeyA', key: 'a', timeStamp: 5070 });
    set(5100);
    const result = controller.input({ type: 'insert', text: 'b' }, 5082);
    expect(result.status).toBe('finished');
    const finished = controller.result!;
    expect(finished.keyTimings).toEqual([['KeyA', 'a', -2, 68], ['KeyB', 'b', 78, null]]);
    expect(finished.eligibility.reasons).not.toContain('Monotonic clock anomaly');
    expect(finished.metrics.correct).toBe(2);
  });
  it('omits the field when no keys were recorded, keeping old payloads identical', () => {
    const { controller } = controllerAt(0);
    controller.input({ type: 'insert', text: 'ab' }, 10);
    expect('keyTimings' in controller.result!).toBe(false);
  });
  it('ignores IME composition keys and keeps a second press when a keyup was missed', () => {
    const { controller } = controllerAt(0);
    captureKeyDown(controller, { code: 'KeyA', key: 'Process', timeStamp: 1, isComposing: true });
    captureKeyDown(controller, { code: 'KeyA', key: 'a', timeStamp: 2 });
    captureKeyDown(controller, { code: 'KeyA', key: 'a', timeStamp: 40 });
    captureKeyUp(controller, { code: 'KeyA', key: 'a', timeStamp: 60 });
    controller.input({ type: 'insert', text: 'ab' }, 70);
    expect(controller.result!.keyTimings).toEqual([['KeyA', 'a', -68, null], ['KeyA', 'a', -30, -10]]);
  });
});

describe('PendingKeyStamp', () => {
  it('hands the keydown stamp to the next input once', () => {
    const pending = new PendingKeyStamp();
    pending.remember({ key: 'x', timeStamp: 12 });
    expect(pending.take(20)).toBe(12);
    expect(pending.take(20)).toBe(20);
    pending.remember({ key: 'Shift', timeStamp: 30 });
    expect(pending.take(31)).toBe(31);
    pending.remember({ key: 'Backspace', timeStamp: 40 });
    pending.clear();
    expect(pending.take()).toBeNull();
  });
});
