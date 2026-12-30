import { useState } from 'react';
import { Link } from 'react-router-dom';
import { drawLogo } from '@/domain/brand/logo';
import { seasonTrack } from '@/domain/progression/season';
import { suggestedReminderHour } from '@/domain/engagement/reminders';
import type { Profile, League } from '@/domain/progression/types';
import { readReminderPreferences, saveReminderPreferences } from '@/services/reminders';
import { readSeasonBanner, saveSeasonBanner } from '@/services/season-customization';

export function ProgressionExtras({ profile, league, now }: { profile: Profile; league?: League | null; now: number }) {
  const track = seasonTrack(profile, new Date(now).toISOString().slice(0, 10));
  const [reminders, setReminders] = useState(() => readReminderPreferences(profile.ownerId));
  const [hour, setHour] = useState(String(reminders.hour));
  const [notice, setNotice] = useState('');
  const [banner, setBanner] = useState<number | null>(() => readSeasonBanner(profile, new Date(now).toISOString().slice(0, 10)));
  const selected = track.tiers.find(tier => tier.tier === banner && tier.unlocked);
  const share = async (kind: 'progress' | 'streak' | 'league') => {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 630;
    const context = canvas.getContext('2d'); if (!context) { setNotice('Image export is unavailable in this browser. You can still save your rewards as a file.'); return; }
    await document.fonts.ready;
    context.fillStyle = '#0F1218'; context.fillRect(0, 0, 1200, 630);
    drawLogo(context, 64, 88, 36, 'dark');
    context.font = '500 24px Inter, sans-serif'; context.fillStyle = '#A3ABB9'; context.fillText(profile.verification === 'server-verified' ? 'Practice checked by SparowTyping' : 'My typing practice', 64, 150);
    context.font = '700 94px "Chakra Petch", sans-serif'; context.fillStyle = '#ECEFF4';
    const headline = kind === 'streak' ? `${profile.streak.count} days` : kind === 'league' ? league?.rank ? `Rank ${league.rank}` : 'No rank yet' : `${profile.xp.toLocaleString()} XP`;
    let headlineSize = 94;
    while (context.measureText(headline).width > 1072 && headlineSize > 40) { headlineSize -= 2; context.font = `700 ${headlineSize}px "Chakra Petch", sans-serif`; }
    context.fillText(headline, 64, 318);
    context.font = '500 30px Inter, sans-serif'; context.fillStyle = '#A3ABB9'; context.fillText(kind === 'league' && league ? `${league.tier} · ${league.week}` : `Level ${profile.level} · ${profile.title}`, 64, 390);
    context.font = '400 22px Inter, sans-serif'; context.fillText('A little practice. Lasting progress. · sparowtyping.com', 64, 536);
    canvas.toBlob(blob => { if (!blob) { setNotice('Image export could not be prepared.'); return; } const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `sparowtyping-${kind}.png`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }, 'image/png');
  };
  return <>
    <section className="panel p-5 sm:p-7" aria-labelledby="season-title"><h2 id="season-title" className="text-lg font-medium">Your four-week collection</h2><p className="text-sm text-muted-foreground mt-2">{track.start} to {track.end} · {track.xp.toLocaleString()} XP. Every 500 XP opens a free banner for your profile; there are 30. They never change your typing results.</p>
      <div className="rounded-xl border p-5 mt-5" style={selected ? { borderColor: selected.color, background: `linear-gradient(110deg,${selected.color}20,transparent)` } : undefined}><p className="font-medium">{selected ? selected.label : 'Choose an open banner to see it here'}</p><p className="text-sm text-muted-foreground mt-2">Level {profile.level} · {profile.title}</p></div>
      <ol className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-2 mt-5">{track.tiers.map(tier => <li key={tier.rewardId}><button className="w-full min-h-16 rounded-lg border p-2 text-sm" aria-label={`Banner ${tier.tier}, ${tier.threshold} XP, ${tier.unlocked ? 'open' : 'locked'}`} aria-pressed={selected?.tier === tier.tier} disabled={!tier.unlocked} onClick={() => { setBanner(tier.tier); try { saveSeasonBanner(profile, new Date(now).toISOString().slice(0, 10), tier.tier); setNotice('The banner is on your profile now.'); } catch { setNotice('This browser does not save the banner. It stays until you close the page.'); } }}><span className="font-mono">{tier.tier}</span><span className="block text-xs mt-1">{tier.unlocked ? 'Open' : `${tier.threshold} XP`}</span></button></li>)}</ol>
    </section>
    <section className="panel p-5 sm:p-7" aria-labelledby="reminder-title"><h2 id="reminder-title" className="text-lg font-medium">A gentle practice reminder</h2><p className="text-sm text-muted-foreground mt-2">A short reminder on this page, at most once a day and never while you type. It comes only while SparowTyping is open.</p>
      <form className="flex flex-wrap items-end gap-4 mt-5" onSubmit={event => { event.preventDefault(); const value = Number(hour); if (!Number.isInteger(value) || value < 0 || value > 23) { setNotice('Choose a whole hour from 0 to 23.'); return; } try { const next = { ...reminders, hour: value }; saveReminderPreferences(profile.ownerId, next); setReminders(next); setNotice(next.enabled ? 'Reminders are on. You can turn them off here at any time.' : 'Reminders turned off.'); } catch { setNotice('This browser does not save the choice, so no reminder will come.'); } }}>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-6" checked={reminders.enabled} onChange={event => setReminders(value => ({ ...value, enabled: event.target.checked }))} />Remind me</label>
        <label className="block text-sm">Hour (0 to 23)<input className="forge-input block mt-2 w-24" type="number" min="0" max="23" step="1" value={hour} onChange={event => setHour(event.target.value)} /></label><button className="forge-button-secondary" type="submit">Save</button>
        <button className="forge-button-secondary" type="button" onClick={() => setHour(String(suggestedReminderHour(profile.receipts.map(receipt => receipt.at), reminders.timeZone)))}>Use my usual practice hour</button>
      </form><p className="text-xs text-muted-foreground mt-3">Your time zone: {reminders.timeZone.replace(/_/g, ' ')}.</p>
    </section>
    <section className="panel p-5 sm:p-7"><h2 className="text-lg font-medium">Share your progress</h2><p className="text-sm text-muted-foreground mt-2">A picture with your totals. Your name, your email address and what you typed are not on it.</p><div className="flex flex-wrap gap-2 mt-4"><button className="forge-button-secondary" onClick={() => void share('progress')}>Picture of my progress</button><button className="forge-button-secondary" onClick={() => void share('streak')}>Picture of my days</button>{league && <button className="forge-button-secondary" onClick={() => void share('league')}>Picture of my league</button>}<Link className="forge-button-secondary" to="/lessons">Open a lesson</Link></div></section>
    <p role="status" aria-live="polite" className="text-sm">{notice}</p>
  </>;
}
