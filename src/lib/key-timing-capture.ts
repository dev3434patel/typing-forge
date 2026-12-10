import type { SessionController } from './typing-core/session.ts';

type TimedController = Pick<SessionController, 'lastClockReading' | 'recordKeyDown' | 'recordKeyUp'>;
interface KeyLike { code?: string; key: string; timeStamp: number; repeat?: boolean; isComposing?: boolean }

/** Largest age (ms) at which a browser event stamp is still trusted. */
export const MAX_EVENT_STAMP_AGE_MS = 1000;

/**
 * Converts a browser event timestamp (same clock as performance.now()) into a
 * controller instant. The stamp is when the browser saw the key, so it removes
 * handler and render delay from timing. Never moves time backwards: an older
 * stamp than the controller's last reading is lifted to that reading.
 */
export function eventInstant(controller: Pick<SessionController, 'lastClockReading'>, stamp: number | null | undefined, now = performance.now()): number | undefined {
  if (stamp === null || stamp === undefined || !Number.isFinite(stamp) || stamp <= 0) return undefined;
  if (stamp > now || now - stamp > MAX_EVENT_STAMP_AGE_MS) return undefined;
  const floor = controller.lastClockReading;
  return floor !== null && stamp < floor ? floor : stamp;
}

const physicalCode = (event: KeyLike) => (event.code && event.code !== 'Unidentified' ? event.code : `Key:${event.key}`);

/** Records a key press for keystroke dynamics. Auto-repeat and IME composition are ignored. */
export function captureKeyDown(controller: TimedController, event: KeyLike): void {
  if (event.repeat || event.isComposing) return;
  // Raw stamps: dwell and flight need the browser's own instants, unadjusted.
  controller.recordKeyDown(physicalCode(event), event.key, event.timeStamp);
}

/** Records a key release for keystroke dynamics. */
export function captureKeyUp(controller: TimedController, event: KeyLike): void {
  if (!Number.isFinite(event.timeStamp)) return;
  controller.recordKeyUp(physicalCode(event), event.timeStamp);
}

/** Holds the keydown stamp of the key that will produce the next input event. */
export class PendingKeyStamp {
  private stamp: number | null = null;
  remember(event: KeyLike): void {
    if (event.repeat || event.isComposing) return;
    this.stamp = event.key.length === 1 || event.key === 'Backspace' || event.key === 'Delete' || event.key === 'Enter' ? event.timeStamp : null;
  }
  /** The stamp for this input, once; falls back to the input event's own stamp. */
  take(fallback?: number | null): number | null {
    const value = this.stamp ?? fallback ?? null;
    this.stamp = null;
    return value;
  }
  clear(): void { this.stamp = null; }
}
