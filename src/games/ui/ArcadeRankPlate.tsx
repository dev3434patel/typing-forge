import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { dateInZone } from '@/domain/progression/calendar';
import type { Profile } from '@/domain/progression/types';
import { rankPlateModel, type RankPlateModel } from '../progression/rank-plate';

function localZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * Account level and season tier on the arcade hub, so runs visibly feed the same
 * progression as practice. Reads only; storage loads lazily after first paint.
 */
export function ArcadeRankPlate({ owner }: { readonly owner: string }) {
  // The loaded profile is kept with the owner it belongs to, so a stale read for a
  // previous account is never shown while the new owner's read is in flight.
  const [loaded, setLoaded] = useState<{ readonly owner: string; readonly profile: Profile } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    // Recompute "today" across midnight and when the tab comes back, so daily XP and
    // season days left never stay on yesterday's date.
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const load = async () => {
      try {
        const storage = await import('@/services/progression-storage');
        const stored = await storage.readProgression(owner);
        if (cancelled) return;
        setLoaded({ owner, profile: stored.profile });
      } catch {
        if (!cancelled) setLoaded(null);
      }
    };
    void load();
    void import('@/services/progression-service')
      .then((service) => {
        if (cancelled) return;
        unsubscribe = service.subscribeProgression((changed) => {
          if (changed === owner) void load();
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [owner]);

  const profile = loaded && loaded.owner === owner ? loaded.profile : null;
  const today = profile ? dateInZone(now, profile.streak?.zone ?? localZone()) : null;
  const model = useMemo<RankPlateModel | null>(
    () => (profile && today ? rankPlateModel(profile, today) : null),
    [profile, today],
  );

  if (!model) return null;
  const { season } = model;
  return (
    <section className="arcade-rank-plate" aria-label="Your level and season">
      <div className="arcade-rank-level">
        <span className="arcade-rank-badge" aria-hidden="true">
          {model.level}
        </span>
        <div>
          <span className="arcade-scope">LEVEL {model.level} · {model.title.toUpperCase()}</span>
          <div
            className="arcade-rank-bar"
            role="progressbar"
            aria-label="Progress to the next level"
            aria-valuemin={0}
            aria-valuemax={model.levelSpan}
            aria-valuenow={model.levelXp}
          >
            <span style={{ width: `${(model.levelProgress * 100).toFixed(1)}%` }} />
          </div>
          <small>
            {model.levelXp.toLocaleString()} / {model.levelSpan.toLocaleString()} XP to level {model.level + 1}
          </small>
        </div>
      </div>
      <div className="arcade-rank-season">
        <span className="arcade-scope">
          SEASON TIER {season.tier} / {season.tiers} · {season.daysLeft} {season.daysLeft === 1 ? 'DAY' : 'DAYS'} LEFT
        </span>
        <div
          className="arcade-rank-bar"
          role="progressbar"
          aria-label="Progress to the next season tier"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(season.progress * 100)}
        >
          <span style={{ width: `${(season.progress * 100).toFixed(1)}%` }} />
        </div>
        <small>
          {season.nextThreshold === null
            ? 'Every tier unlocked this season'
            : `${season.xp.toLocaleString()} / ${season.nextThreshold.toLocaleString()} season XP`}
        </small>
      </div>
      <div className="arcade-rank-today">
        <span className="arcade-scope">ARCADE XP TODAY</span>
        <strong>
          {model.gameXpToday.toLocaleString()}
          <small> / {model.gameXpCap.toLocaleString()}</small>
        </strong>
        <Link to="/progression">Rewards and cosmetics</Link>
      </div>
    </section>
  );
}
