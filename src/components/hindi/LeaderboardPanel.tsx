import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ExamPreset } from '@/domain/indic/presets';
import type { IndicLayout } from '@/domain/indic/types';
import { useAuth } from '@/hooks/useAuth';
import { getLeaderboard, submitLeaderboard, type HindiBoard, type HindiFailure } from '@/services/hindi-api';
import { formatNumber, formatSpeed, type HindiUiLocale } from './i18n';
import { layoutName, presetName } from './labels';
import type { HindiExamResult } from './useHindiExam';

interface Props {
  locale: HindiUiLocale;
  preset: ExamPreset;
  layout: IndicLayout;
  result: HindiExamResult;
}

/**
 * Weekly board for one exam and layout. Signed-in typists can add a result; the server applies the
 * anti-cheat rules (no paste, no focus loss, plausible key timing, at least 100 correct words).
 */
export function LeaderboardPanel({ locale, preset, layout, result }: Props) {
  const hi = locale === 'hi';
  const { user } = useAuth();
  const [board, setBoard] = useState<HindiBoard | null>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'added' | 'offline'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await getLeaderboard({ preset: preset.id, layout: layout.id, period: 'week', limit: 10 });
    if (response.ok) setBoard(response.value);
    else setStatus((current) => (current === 'idle' ? 'offline' : current));
  }, [layout.id, preset.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    if (!user) return;
    setStatus('sending');
    const { score, evidence } = result;
    const response = await submitLeaderboard(user.id, {
      preset_id: preset.id,
      layout_id: layout.id,
      net_wpm: score.netWpm,
      gross_wpm: score.grossWpm,
      accuracy: score.accuracy,
      correct_words: Math.max(0, Math.round(score.typedWords - score.mistakes)),
      duration_seconds: Math.round(result.elapsedMs / 1000),
      paste_events: evidence.pasteEvents,
      focus_lost: evidence.focusLost,
      median_interkey_ms: Math.round(evidence.medianInterKeyMs),
      min_interkey_ms: Math.round(evidence.minInterKeyMs),
    });
    if (response.ok) {
      setStatus('added');
      setMessage(hi ? 'परिणाम इस सप्ताह के लीडरबोर्ड में जुड़ गया।' : 'Added to this week’s leaderboard.');
      void load();
    } else {
      const failure = response as HindiFailure;
      setStatus('idle');
      setMessage(
        failure.reason === 'ineligible'
          ? hi
            ? 'यह प्रयास लीडरबोर्ड के नियम पूरे नहीं करता: कम से कम 100 सही शब्द, 90% शुद्धता, कोई चिपकाना नहीं और टेस्ट विंडो न छोड़ना।'
            : 'This attempt does not meet the leaderboard rules: at least 100 correct words, 90% accuracy, no pasting and no leaving the test window.'
          : failure.message,
      );
    }
  };

  if (status === 'offline' && !board) return null;

  return (
    <section className="hx-card" aria-labelledby="hx-board-title">
      <header>
        <h2 id="hx-board-title">{hi ? 'इस सप्ताह का लीडरबोर्ड' : 'This week’s leaderboard'}</h2>
        <span className="text-xs text-muted-foreground">
          {presetName(preset, locale)} · {layoutName(layout, locale)}
        </span>
      </header>
      {board?.entries.length ? (
        <table className="hx-table mt-3">
          <thead>
            <tr>
              <th>#</th>
              <th>{hi ? 'नाम' : 'Typist'}</th>
              <th>{hi ? 'शुद्ध WPM' : 'Net WPM'}</th>
              <th>{hi ? 'शुद्धता' : 'Accuracy'}</th>
            </tr>
          </thead>
          <tbody>
            {board.entries.map((entry) => (
              <tr key={`${entry.rank}-${entry.handle}`} style={entry.isYou ? { color: 'hsl(var(--primary))' } : undefined}>
                <td className="font-mono">{entry.rank}</td>
                <td>{entry.handle}</td>
                <td className="font-mono">{formatSpeed(entry.netWpm)}</td>
                <td className="font-mono">{formatNumber(entry.accuracy, 1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">{hi ? 'इस सप्ताह अभी कोई प्रविष्टि नहीं।' : 'No entries yet this week.'}</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {user ? (
          <button type="button" className="forge-button-secondary" disabled={status !== 'idle'} onClick={() => void submit()}>
            {status === 'sending' ? (hi ? 'भेजा जा रहा है…' : 'Sending…') : hi ? 'लीडरबोर्ड में जोड़ें' : 'Add to the leaderboard'}
          </button>
        ) : (
          <Link className="forge-button-secondary" to="/auth">
            {hi ? 'लीडरबोर्ड के लिए साइन इन करें' : 'Sign in to join the leaderboard'}
          </Link>
        )}
        {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      </div>
    </section>
  );
}
