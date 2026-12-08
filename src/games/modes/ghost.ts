import type { SessionResult } from '@/lib/typing-core';
import { activeOffset, replaySession } from '@/lib/typing-core/metrics';
import {
  alignTranscript,
  applyEvent,
  emptyTranscript,
  graphemes,
  normalizeTarget,
  segmentPrecedesEvent,
  targetGraphemes,
} from '@/lib/typing-core/transcript';
import { EVIDENCE_TTL_MS } from '@/lib/evidence-policy';
import { quotes, type QuoteLength } from '@/lib/quotes';
import { hashSeed } from '../engine/random';
import type { Difficulty } from '../engine/types';

export interface GhostTrack {
  sessionId: string;
  text: string;
  durationMs: number;
  points: readonly { at: number; units: number }[];
  targetUnits: number;
}

/**
 * §8.2: Deterministic sentence/clause word sequence from the SparowType content library
 * (`@/lib/quotes`, CC0-1.0) scaled by difficulty length tier (`short` / `medium` / `long`),
 * normalized to lowercase `[a-z]+` tokens (`length >= 2`) for target-list contract parity.
 */
export function ghostPassageWords(seed: string, difficulty: Difficulty): string[] {
  const lengthTier: QuoteLength =
    difficulty === 'hard' ? 'long' : difficulty === 'normal' ? 'medium' : 'short';
  const count = lengthTier === 'long' ? 4 : lengthTier === 'medium' ? 2 : 1;
  const start = hashSeed(`ghost-gp:${seed}:${difficulty}`) % quotes.length;
  const combined = Array.from(
    { length: count },
    (_, offset) => quotes[(start + offset) % quotes.length].text,
  ).join(' ');
  return combined
    .split(/\s+/u)
    .map(token => token.normalize('NFKD').toLowerCase().replace(/[^a-z]+/g, ''))
    .filter(word => word.length >= 2);
}

export function isCanonicalReplay(value: unknown): value is SessionResult {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<SessionResult>;
  return candidate.schemaVersion === 3 && candidate.metricsVersion === 'forge-v3' && typeof candidate.ownerScope === 'string' &&
    typeof candidate.clientSessionId === 'string' && typeof candidate.targetText === 'string' && typeof candidate.elapsedMs === 'number' && Number.isFinite(candidate.elapsedMs) &&
    typeof candidate.finishedAtWall === 'number' && Number.isFinite(candidate.finishedAtWall) && !!candidate.configuration && typeof candidate.configuration === 'object' &&
    !!candidate.metrics && typeof candidate.metrics === 'object' && Array.isArray(candidate.events) && candidate.events.length <= 20_000 &&
    Array.isArray(candidate.pauseIntervals) && Array.isArray(candidate.issuedTargetSegments);
}

/**
 * §8.2: Rebuild frame-identical ghost progress directly from the stored canonical
 * keystroke event log at original active timing (never trusting client UI scores).
 */
export function buildGhostTrack(session: SessionResult, owner: string, now = Date.now()): GhostTrack | null {
  if (!Number.isFinite(now) || session.finishedAtWall + EVIDENCE_TTL_MS <= now || session.ownerScope !== owner || session.events.length > 20_000 || session.elapsedMs <= 0 || session.elapsedMs > 600_000 || !session.targetText.trim()) return null;
  try {
    const finiteFinal = !['time', 'zen'].includes(session.configuration.mode);
    const replay = replaySession(session.configuration, session.events, session.elapsedMs, {
      targetText: session.targetText,
      pauseIntervals: session.pauseIntervals,
      issuedTargetSegments: session.issuedTargetSegments,
      finiteFinal,
    });

    const policy =
      session.configuration.scoringPolicy ??
      (session.configuration.mode === 'code' ? 'code' : 'prose');
    const initialTarget = normalizeTarget(session.configuration.initialTarget, policy);
    const segments = session.issuedTargetSegments;
    const pauses = session.pauseIntervals;
    const state = emptyTranscript();
    let issuedTarget = segments.length > 0 ? initialTarget : session.targetText;
    let segmentIndex = 0;

    const points: { at: number; units: number }[] = [{ at: 0, units: 0 }];
    for (const event of session.events) {
      const activeMs = Math.min(session.elapsedMs, Math.max(0, activeOffset(event.offsetMs, pauses)));
      if (
        activeMs > session.elapsedMs ||
        (session.configuration.durationMs !== undefined && activeMs >= session.configuration.durationMs)
      ) {
        continue;
      }
      while (segmentIndex < segments.length && segmentPrecedesEvent(segments[segmentIndex], event)) {
        issuedTarget += segments[segmentIndex++].text;
      }
      applyEvent(state, event, issuedTarget, session.configuration);
      const aligned =
        policy === 'free'
          ? { creditedUnits: 0 }
          : alignTranscript(targetGraphemes(issuedTarget), state.units, policy, false, state.submissions);
      const units = Math.max(0, aligned.creditedUnits);
      const prev = points[points.length - 1];
      if (activeMs === 0) {
        // Keep { at: 0, units: 0 } anchor at index 0 so ghostUnits(track, 0) === 0,
        // and place any t=0 keystroke credit immediately after at { at: 0, units }.
        if (points.length === 1) points.push({ at: 0, units });
        else points[points.length - 1] = { at: 0, units };
      } else if (prev.at === activeMs) {
        points[points.length - 1] = { at: activeMs, units };
      } else {
        points.push({ at: activeMs, units });
      }
    }

    const finalUnits = Math.max(0, replay.metrics.creditedUnits);
    const tail = points[points.length - 1];
    if (tail.at < session.elapsedMs) {
      points.push({ at: session.elapsedMs, units: finalUnits });
    } else {
      points[points.length - 1] = { at: session.elapsedMs, units: finalUnits };
    }

    const hasWordSubmits = session.events.some(event => event.type === 'submit');
    const wordTokens = session.targetText.trim().split(/\s+/u).filter(Boolean);
    const targetUnits = hasWordSubmits
      ? Math.max(1, wordTokens.reduce((sum, w) => sum + graphemes(w).length, 0))
      : Math.max(1, graphemes(session.targetText).length);

    return {
      sessionId: session.clientSessionId,
      text: session.targetText,
      durationMs: session.elapsedMs,
      points,
      targetUnits,
    };
  } catch {
    return null;
  }
}

export function ghostUnits(track: GhostTrack, elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  const end = track.points.at(-1)!;
  if (elapsedMs >= end.at) return end.units;
  for (let i = 1; i < track.points.length; i++) {
    if (track.points[i].at > elapsedMs) {
      const a = track.points[i - 1];
      const b = track.points[i];
      const span = b.at - a.at;
      if (span <= 0) return Math.max(0, b.units);
      const ratio = (elapsedMs - a.at) / span;
      return Math.max(0, a.units + (b.units - a.units) * ratio);
    }
  }
  return Math.max(0, end.units);
}

export const BOT_NAMES = ['Steady', 'Sprinter', 'Comeback', 'Perfect', 'Wild'] as const;
/** Modelled bots; these positions are never labelled as people or recorded as user metrics. */
export function botUnits(index: number, elapsedMs: number, wpm: number): number {
  const seconds = Math.max(0, elapsedMs) / 1000, rate = Math.max(5, wpm) * 5 / 60;
  const factor = [1, 0.93, 1.04, 1.1, 1][index] ?? 1;
  const variation = index === 1 ? Math.min(seconds, 12) * 0.35 : index === 2 ? -Math.min(seconds, 12) * 0.25 : index === 4 ? Math.sin(seconds / 4) * 1.8 : 0;
  return Math.max(0, rate * (seconds * factor + variation));
}
