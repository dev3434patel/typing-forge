import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { dailyGauntletApi, isBackendConfigured, type DailyBoard } from '@/services/php-api';

export type DailySubmitState =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'done'; notice: string; score: number }
  | { kind: 'error'; message: string };

/** Today's shared Daily Gauntlet board: top runs replayed by the server, plus your own row. */
export function DailyBoardPanel({
  signedIn,
  refreshKey,
  submit,
  seededBoard,
}: {
  signedIn: boolean;
  refreshKey: number;
  submit: DailySubmitState;
  seededBoard?: DailyBoard | null;
}) {
  const [board, setBoard] = useState<DailyBoard | null>(seededBoard ?? null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'offline'>(seededBoard ? 'ready' : 'loading');

  useEffect(() => {
    if (seededBoard) {
      setBoard(seededBoard);
      setStatus('ready');
    }
  }, [seededBoard]);

  useEffect(() => {
    if (!isBackendConfigured) {
      setStatus('offline');
      return;
    }
    let cancelled = false;
    dailyGauntletApi
      .board()
      .then(({ board: next }) => {
        if (cancelled) return;
        setBoard(next);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('offline');
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (status === 'offline') {
    return (
      <section className="arcade-daily-board" aria-label="Daily Gauntlet board">
        <h2>Today’s board</h2>
        <p className="arcade-daily-board-note">
          The online board is unavailable right now. Your runs still count toward your streak on
          this device.
        </p>
      </section>
    );
  }

  const entries = board?.entries.slice(0, 10) ?? [];
  const you = board?.you ?? null;
  return (
    <section className="arcade-daily-board" aria-label="Daily Gauntlet board" aria-busy={status === 'loading'}>
      <div className="arcade-daily-board-head">
        <h2>Today’s board</h2>
        <span>
          {board ? `${board.utcDate} UTC · ${board.players} ${board.players === 1 ? 'player' : 'players'}` : 'Loading…'}
        </span>
      </div>

      {submit.kind === 'sending' && (
        <p className="arcade-daily-board-note" role="status">
          Sending your ranked run for a server replay…
        </p>
      )}
      {submit.kind === 'done' && (
        <p className="arcade-daily-board-note is-good" role="status">
          {submit.notice} Board score {submit.score.toLocaleString()}.
        </p>
      )}
      {submit.kind === 'error' && (
        <p className="arcade-daily-board-note is-bad" role="alert">
          {submit.message}
        </p>
      )}

      {entries.length === 0 ? (
        <p className="arcade-daily-board-note">
          No ranked runs yet today. The first finished run tops the board.
        </p>
      ) : (
        <table className="arcade-daily-board-table">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Player</th>
              <th scope="col">Board score</th>
              <th scope="col">WPM</th>
              <th scope="col">Accuracy</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={`${entry.rank}:${entry.handle}`} data-you={entry.isYou ? 'true' : undefined}>
                <td>{entry.rank}</td>
                <td>{entry.isYou ? `${entry.handle} (you)` : entry.handle}</td>
                <td>{entry.score.toLocaleString()}</td>
                <td>{Math.round(entry.wpm)}</td>
                <td>{entry.accuracy.toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {you && !entries.some((entry) => entry.isYou) && (
        <p className="arcade-daily-board-note">
          {you.status === 'verified' && you.rank
            ? `You are #${you.rank} with ${you.score.toLocaleString()} points.`
            : 'Your run is waiting for a quick review before it appears here.'}
        </p>
      )}
      {!signedIn && (
        <p className="arcade-daily-board-note">
          <Link to="/auth">Sign in</Link> to put your ranked run on the board.
        </p>
      )}
      <p className="arcade-daily-board-foot">
        Board score = Net WPM × accuracy² × 10 + 5 per word (separate from the in-game score). Every run is replayed on the server from its
        keystrokes; one ranked run per day counts.
      </p>
    </section>
  );
}
