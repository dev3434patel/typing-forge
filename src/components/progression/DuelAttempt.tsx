import { useCallback, useEffect, useRef, useState } from 'react';
import { SessionController, type SessionClock, type SessionConfig, type SessionResult } from '@/lib/typing-core';
import { TypingArea } from '@/components/typing/TypingArea';
import { SessionResults } from '@/components/typing/SessionResults';
import { useIssuedChallengeCountdown } from '@/hooks/useIssuedChallengeCountdown';
import { useTestResults } from '@/hooks/useTestResults';
import { duelSessionConfiguration, type DuelChallenge } from '@/domain/progression/social';
import { SocialApi, type SocialSnapshot } from '@/services/social-api';
import { sessionRepository } from '@/services/session-repository';
import { authService } from '@/services/php-api';
import { claimProgression } from '@/services/progression-service';
import { progressionGeneration } from '@/services/progression-storage';
import { createIssuedChallengeController } from '@/lib/challenge-timing';

export function DuelAttempt({ ownerId, duelId, challenge, clock, onUpdate, onClose }: { ownerId: string; duelId: string; challenge: DuelChallenge; clock: SessionClock; onUpdate: (value: SocialSnapshot) => void; onClose: () => void }) {
  const { saveSession, syncState } = useTestResults();
  const [bundle, setBundle] = useState<{ configuration: SessionConfig; controller: SessionController; preparationRemainingMs: number | null } | null>(null), [result, setResult] = useState<SessionResult | null>(null), [error, setError] = useState<string | null>(null), [sending, setSending] = useState(false), [accepted, setAccepted] = useState(false), [expired, setExpired] = useState(false);
  const alive = useRef(true), submitted = useRef<string | null>(null), generation = useRef(progressionGeneration(ownerId));
  const now = useIssuedChallengeCountdown(!bundle && !result && !expired ? Date.parse(challenge.starts_at) : null, clock);
  const owns = useCallback(() => alive.current && authService.currentSession()?.user?.id === ownerId && progressionGeneration(ownerId) === generation.current, [ownerId]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (bundle || result || expired || clock.wallNow() < Date.parse(challenge.starts_at)) return;
    try { const configuration = duelSessionConfiguration(challenge, ownerId, crypto.randomUUID()); setBundle({ configuration, ...createIssuedChallengeController(configuration, challenge, 0, clock) }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The duel could not start.'); setExpired(true); }
  }, [bundle, challenge, now, clock, ownerId, result, expired]);
  useEffect(() => { if (!bundle || result || bundle.preparationRemainingMs === null) return; const timer = setTimeout(() => { if (bundle.controller.status === 'ready') { setError('You did not begin in time. A duel has only one try, so it cannot start again.'); setExpired(true); setBundle(null); } }, Math.max(0, bundle.preparationRemainingMs) + 1); return () => clearTimeout(timer); }, [bundle, result]);
  const send = useCallback(async (value: SessionResult) => {
    if (!owns()) return; setSending(true); setError(null);
    try {
      const response = await new SocialApi(ownerId).submitDuel(duelId, value);
      if (!owns()) return;
      if (!response.accepted) throw new Error('The result did not reach the server. Please try again.');
      const record = await sessionRepository.get(ownerId, value.clientSessionId);
      if (!owns()) return;
      if (record) await sessionRepository.save({ ...record, accepted: response.accepted, state: 'synced', nextAttemptAt: 0, message: 'Your duel result is saved.', errorCode: undefined });
      if (!owns()) return;
      setAccepted(true); onUpdate(response); void claimProgression(value).catch(() => {});
    } catch (cause) { if (owns()) setError(cause instanceof Error ? cause.message : 'The result is on this device only. Please send it again.'); }
    finally { if (owns()) setSending(false); }
  }, [duelId, onUpdate, ownerId, owns]);
  const finish = useCallback((value: SessionResult) => {
    setResult(value); if (submitted.current === value.clientSessionId) return; submitted.current = value.clientSessionId;
    void saveSession(value, { localOnly: true }).then(() => { if (value.elapsedMs === 30000 && value.finishReason === 'timeout') return send(value); }).catch(cause => { if (owns()) setError(cause instanceof Error ? cause.message : 'The result could not be saved on this device.'); });
  }, [saveSession, send, owns]);
  return <section className="space-y-5" aria-label="Your private duel attempt"><div className="panel p-4 text-sm"><p>One try · 30 seconds · English · QWERTY keyboard · you can correct only the word you are typing</p><p className="text-xs text-muted-foreground mt-2">Your friend gets the same text and a countdown of their own. The results are compared when both have been checked. {(challenge.configuration.settings?.timingPolicy === 'first-input-v1')?'The clock starts with your first letter and then does not stop.':'The clock started when the duel opened.'}</p></div>{error && <p className="panel p-4 text-sm text-destructive" role="alert">{error}</p>}{result ? <><SessionResults result={result} onRestart={onClose} saveStatus={syncState} />{accepted ? <p role="status" className="text-sm text-primary">Your result has arrived. You see both results when your friend has finished.</p> : <><p className="text-sm text-muted-foreground">{sending ? 'Your result is being checked…' : result.elapsedMs === 30000 ? 'Your result has not been sent yet.' : 'You stopped before the end. A duel needs the full 30 seconds, so this one counts only as your own practice.'}</p>{!sending && result.elapsedMs === 30000 && <button className="forge-button-secondary" onClick={() => void send(result)}>Send it again</button>}</>}<button className="forge-button-secondary" onClick={onClose}>Back to your duels</button></> : bundle ? <TypingArea key={bundle.configuration.clientSessionId} configuration={bundle.configuration} controller={bundle.controller} onTestComplete={finish} /> : expired ? <button className="forge-button-secondary" onClick={onClose}>Back to your duels</button> : <div className="panel p-10 text-center" aria-live="polite"><p className="eyebrow">Find a comfortable rhythm</p><p className="text-6xl font-mono text-primary my-6">{Math.max(1, Math.ceil((Date.parse(challenge.starts_at) - now) / 1000))}</p><p className="text-sm text-muted-foreground">{(challenge.configuration.settings?.timingPolicy === 'first-input-v1')?'You can begin after the countdown. The clock starts with your first letter.':'The clock starts when the countdown ends.'}</p></div>}</section>;
}
