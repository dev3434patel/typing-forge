/**
 * Public entry of the @sparowtype/core package (see packages/core).
 * It re-exports the engine the SparowTyping site runs, so both always score alike.
 * Everything exported here is covered by semantic versioning.
 */
import { SessionController } from '../lib/typing-core/session.ts';
import { fromSessionResult } from '../domain/metrics/canonical.ts';
import type { SessionClock, SessionConfig, SessionResult } from '../lib/typing-core/types.ts';

export { SessionController } from '../lib/typing-core/session.ts';
export { graphemes, normalizeTarget, utf16ToGraphemeOffset, SEGMENTATION_POLICY } from '../lib/typing-core/transcript.ts';
export { replaySession, replaySnapshot, traceSessionWords } from '../lib/typing-core/metrics.ts';
export { editFromText, graphemeChange, splitPendingCluster, type GraphemeChange } from '../lib/typing-core/edit.ts';
export type {
  CharacterSlot, FinishReason, InputProvenance, NormalizedEdit, PauseInterval, ScoringPolicy, SessionClock,
  SessionConfig, SessionEvent, SessionMetricValues, SessionMode, SessionResult, SessionSnapshot, TimeSample,
} from '../lib/typing-core/types.ts';
export {
  parsePracticePack, serializePracticePack, validatePracticePack, PracticePackError,
  PRACTICE_PACK_FORMAT, PRACTICE_PACK_LIMITS, PRACTICE_PACK_VERSION, type PracticePack, type PracticePassage,
} from '../lib/practice-pack.ts';

/** Time from the host's monotonic clock, with the wall clock for start and finish dates. */
export const systemClock: SessionClock = {
  now: () => globalThis.performance.now(),
  wallNow: () => Date.now(),
};
let sessionNumber = 0;
/** Identifies a session within one app. It is not a secret and not a security token. */
function sessionId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `session-${Date.now().toString(36)}-${++sessionNumber}`;
}
export interface TypingSessionOptions extends Partial<Omit<SessionConfig, 'initialTarget'>> {
  /** The text to type. */
  text: string;
  /** Replace the clock in tests, simulations or server replays. */
  clock?: SessionClock;
}
/**
 * Start here. Without `durationMs` the session ends when the text is typed;
 * with it, the session is timed. The clock starts at the first typed character.
 */
export function createTypingSession({ text, clock = systemClock, ...config }: TypingSessionOptions): SessionController {
  return new SessionController({
    ...config,
    clientSessionId: config.clientSessionId ?? sessionId(),
    mode: config.mode ?? (config.durationMs === undefined ? 'custom' : 'time'),
    initialTarget: text,
  }, clock);
}

export interface SessionStatistics {
  /** Net speed: correct words only, five characters to a word. Null when nothing was timed. */
  wpm: number | null;
  /** Speed of all text still present at the end. */
  rawWpm: number | null;
  /** Correct keystrokes out of all typed characters, 0 to 100. Corrected mistakes still count. */
  accuracy: number | null;
  /** Correct characters in the final text, 0 to 100. */
  finalTextAccuracy: number | null;
  consistency: number | null;
  durationMs: number;
  mistakes: {
    /** Wrong characters typed, fixed or not. */
    typed: number;
    /** Wrong characters that were deleted again. */
    corrected: number;
    /** Differences left between the text and what was typed, including text not reached. */
    uncorrected: number;
  };
  /** Total, corrected and uncorrected error rates (Soukoreff and MacKenzie, 2003), 0 to 100. */
  errorRates: { total: number; corrected: number; uncorrected: number };
  /** Keystrokes for each character of the final text. 1 is perfect. */
  keystrokesPerCharacter: number | null;
}
/** The usual numbers for a results screen, all taken from the session's own scoring. */
export function sessionStatistics(result: SessionResult): SessionStatistics {
  const { metrics } = result;
  const errors = fromSessionResult(result);
  return {
    wpm: metrics.wpm,
    rawWpm: metrics.rawWpm,
    accuracy: metrics.inputAccuracy,
    finalTextAccuracy: metrics.finalTextAccuracy,
    consistency: metrics.consistency,
    durationMs: result.elapsedMs,
    mistakes: { typed: metrics.incorrectAttempts, corrected: errors.IF, uncorrected: errors.INF },
    errorRates: { total: errors.TER, corrected: errors.CER, uncorrected: errors.UER },
    keystrokesPerCharacter: errors.KSPC,
  };
}
