import { useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Flame, CalendarDays } from 'lucide-react';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { PageGuide } from '@/components/layout/PageGuide';
import { useAuth } from '@/hooks/useAuth';
import { usePreferences } from '@/contexts/PreferencesContext';
import { GAMES, DAILY_VARIANT } from '../catalog';
import { activeStreak, readGames, recordKey } from '../core/records';
import { utcDay } from '../core/random';
import { GamePreview } from './GamePreview';
import { formatNumber, prefersReducedMotion } from './shared';
import './games.css';
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";

/** The games hub: live previews, personal bests and the next number to beat. */
export default function GamesHub() {
  const { user } = useAuth();
  const owner = user?.id ?? 'guest';
  const navigate = useNavigate();
  const { preferences } = usePreferences();
  const reduced = prefersReducedMotion(preferences.reducedMotion);
  const store = useMemo(() => readGames(owner), [owner]);
  const streak = activeStreak(store);
  const today = utcDay();
  const dailyBest = store.daily?.day === today ? store.daily.best : 0;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const index = Number(event.key) - 1;
      if (index >= 0 && index < GAMES.length) navigate(`/games/${GAMES[index].id}`);
      if (event.key.toLowerCase() === 'd' && !event.shiftKey) navigate(`/games/sky-strike?mode=${DAILY_VARIANT}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="forge-shell">
      <Header />
      <main id="main-content" className="sg-hub">
        <header className="sg-hub-head">
          <div>
            <h1>Typing games</h1>
            <p>Four games, four skills. Each run counts toward your best, and your weakest keys show up more often.</p>
          </div>
          <div className="sg-hub-meta">
            <div className="sg-streak-chip" data-active={streak > 0}>
              <Flame size={18} aria-hidden="true" />
              <span>{streak > 0 ? <><strong>{streak}</strong>-day streak</> : 'No streak yet. Play today to start one.'}</span>
            </div>
            <Link to={`/games/sky-strike?mode=${DAILY_VARIANT}`} className="sg-daily">
              <CalendarDays size={18} aria-hidden="true" />
              <span>
                <strong>Daily run</strong>
                <small>{dailyBest > 0 ? `Today's best ${formatNumber(dailyBest)}` : `Same waves for everyone · ${today}`}</small>
              </span>
              <kbd>D</kbd>
            </Link>
          </div>
        </header>

        <ul className="sg-grid">
          {GAMES.map((game, index) => {
            const record = store.records[recordKey(game.id, game.defaultVariant)];
            const best = record?.best;
            const runs = Object.entries(store.records).filter(([key]) => key.startsWith(`${game.id}:`)).reduce((sum, [, value]) => sum + value.runs, 0);
            return (
              <li key={game.id} className="sg-tile" style={{ ['--tile-accent' as string]: game.accent }}>
                <Link to={`/games/${game.id}`} className="sg-tile-link" data-game-link={game.id}>
                  <div className="sg-tile-art">
                    <GamePreview id={game.id} reduced={reduced} variant={game.defaultVariant} />
                    <kbd className="sg-tile-key">{index + 1}</kbd>
                  </div>
                  <div className="sg-tile-body">
                    <p className="sg-tile-skill">{game.skill}</p>
                    <h2>{game.name}</h2>
                    <p className="sg-tile-tag">{game.tagline}</p>
                    {index === 0 ? <ul className="sg-tile-how">{game.howTo.map(step => <li key={step}>{step}</li>)}</ul> : null}
                    <p className="sg-tile-best">
                      {best ? <>Best <strong>{formatNumber(best.score)}</strong><span> · beat {formatNumber(best.score + 1)} next</span></> : <span>Not played yet</span>}
                      {runs > 0 ? <span className="sg-tile-runs">{runs} run{runs === 1 ? '' : 's'}</span> : null}
                      <span className="sg-tile-play">Play {game.name}</span>
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>

        <LazyAdSlot placement="inContent" className="my-10" />
        <section className="sg-about" aria-labelledby="sg-about-title">
          <h2 id="sg-about-title">Why these games make you faster</h2>
          <div className="sg-about-grid">
            <p><strong>Every letter counts.</strong> A game counts each correct letter, five letters make a word, and the clock runs from the first letter to the last. The typing test is stricter: there only whole correct words count, so its number is often a little lower.</p>
            <p><strong>Your weak keys come back.</strong> Words are picked to include the letters your lessons flagged as slow or error-prone.</p>
            <p><strong>One skill per game.</strong> Sky Strike trains reaction, Word Stack fast choices, High Wire accuracy and Ghost Sprint sustained speed.</p>
            <p><strong>Your data stays here.</strong> Scores and bests are saved on this device. You can <Link to="/profile#delete">delete them any time</Link>.</p>
          </div>
        </section>
        <div className="mt-10"><PageGuide heading="Questions about typing games" /></div>
      </main>
      <Footer />
    </div>
  );
}
