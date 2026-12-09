import { useEffect, useState } from 'react';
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
  const [model, setModel] = useState<RankPlateModel | null>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    const load = async () => {
      try {
        const storage = await import('@/services/progression-storage');
        const stored = await storage.readProgression(owner);
        if (cancelled) return;
        const profile: Profile = stored.profile;
        const today = dateInZone(Date.now(), profile.streak?.zone ?? localZone());
        setModel(rankPlateModel(profile, today));
      } catch {
        if (!cancelled) setModel(null);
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
