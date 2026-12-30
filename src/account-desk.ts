import { plain } from '@/account/desk-help';
import type { Desk, Row, State } from '@/account/desk-types';
import { gameInfo } from '@/arcade/catalog';
import { activeStreak, readGames } from '@/arcade/core/records';
import { listResults } from '@/components/hindi/history-store';
import { LANGUAGE_PAGES } from '@/components/indic/indic-routes';
import { readIndicHistory } from '@/components/indic/indic-history';
import { INDIC_LANGUAGES } from '@/domain/indic/layouts';
import { getPreset } from '@/domain/indic/presets';
import { accountLang } from '@/lib/account-lang';
import type { Work } from '@/lib/finished';
import { localDateKey } from '@/services/history-model';
import { sessionRepository } from '@/services/session-repository';

/** What the account window can show of the work in this browser. Passages and what was typed are never part of it. */
const speed = (wpm: number) => `${plain(Math.round(wpm * 10) / 10)} WPM`;
const percent = (accuracy: number) => `${plain(Math.round(accuracy * 10) / 10)}%`;
const known = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const both = (wpm?: number | null, accuracy?: number | null) => [known(wpm) ? speed(wpm) : '', known(accuracy) ? percent(accuracy) : ''].filter(Boolean).join(', ');
const verdict = (passed: boolean | null | undefined): State | undefined =>
  passed === true ? { text: { en: 'Passed', hi: 'पास' }, tone: 'good' } : passed === false ? { text: { en: 'Not passed yet', hi: 'अभी पास नहीं' }, tone: 'care' } : undefined;
/** The kind of a test in a few words. Only what differs from the usual test is named. */
function kindOf(key: string, hi: boolean): string {
  try {
    const c = JSON.parse(key) as { mode?: string; durationMs?: number; words?: number; language?: string; layout?: string; punctuation?: boolean; numbers?: boolean };
    const [en, inHindi] = c.mode === 'time' && c.durationMs ? [`${c.durationMs / 1000} seconds`, `${c.durationMs / 1000} सेकंड`] : c.mode === 'words' && c.words ? [`${c.words} words`, `${c.words} शब्द`]
      : ({ quote: ['Quote', 'उद्धरण'], code: ['Code', 'कोड'], zen: ['Free writing', 'मुक्त लेखन'], custom: ['Your own text', 'आपका अपना टेक्स्ट'], learn: ['Lessons', 'पाठ'], learning: ['Lessons', 'पाठ'], race: ['Races', 'रेस'] } as Record<string, string[]>)[c.mode ?? ''] ?? ['Typing test', 'टाइपिंग टेस्ट'];
    return [hi ? inHindi : en, c.punctuation && (hi ? 'विराम चिह्न' : 'punctuation'), c.numbers && (hi ? 'अंक' : 'numbers'), c.layout && c.layout !== 'qwerty' && c.layout].filter(Boolean).join(', ');
  } catch { return hi ? 'पुराने टेस्ट' : 'Older tests'; }
}
/** Exams change over the years, so an old result can name one that is gone. */
const exam = (id: string, hi: boolean) => { try { const preset = getPreset(id); return hi ? preset.nameHi : preset.name; } catch { return hi ? 'कस्टम टेस्ट' : 'Custom test'; } };
const time = (seconds: number, hi: boolean) => {
  const minutes = Math.round(seconds / 60), hours = Math.floor(minutes / 60);
  if (seconds > 0 && minutes < 1) return hi ? '1 मिनट से कम' : 'under 1 min';
  return hours ? `${plain(hours)} ${hi ? 'घंटे' : 'h'} ${minutes % 60} ${hi ? 'मिनट' : 'min'}` : `${minutes} ${hi ? 'मिनट' : 'min'}`;
};
/** The best of each kind, the ones that were practised last first. */
function bests<T extends { at: number; wpm: number }>(all: T[], kind: (one: T) => string): (T & { n: number; last: number })[] {
  const found = new Map<string, T & { n: number; last: number }>();
  for (const one of all) {
    const id = kind(one), before = found.get(id);
    found.set(id, { ...(before && before.wpm >= one.wpm ? before : one), n: (before?.n ?? 0) + 1, last: Math.max(before?.last ?? 0, one.at) });
  }
  return [...found.values()].sort((a, b) => b.last - a.last).slice(0, 10);
}

export const deskOf = (owner: () => string): Desk => ({
  kinds: {
    test: { en: 'Typing test', hi: 'टाइपिंग टेस्ट' },
    lesson: { en: 'Lesson', hi: 'पाठ' },
    exam: { en: 'Hindi exam test', hi: 'हिंदी परीक्षा टेस्ट' },
    indic: { en: 'Indian language test', hi: 'भारतीय भाषा का टेस्ट' },
    game: { en: 'Game', hi: 'गेम' },
    certificate: { en: 'Certificate', hi: 'प्रमाणपत्र' },
    chart: { en: 'Keyboard chart', hi: 'कीबोर्ड चार्ट' },
    report: { en: 'Report', hi: 'रिपोर्ट' },
  },
  note: ({ more }, path) => {
    if (typeof more?.report === 'string') return { kind: 'report', about: more.report, open: '/stats' };
    const work = more as unknown as Work | undefined, hi = accountLang(path.split('?')[0]) === 'hi';
    if (!work?.kind || !work.name) return null;
    const score = known(work.score) ? `${plain(work.score)} ${hi ? 'अंक' : 'points'}` : '';
    const passed = work.passed === true ? (hi ? 'पास' : 'passed') : work.passed === false ? (hi ? 'अभी पास नहीं' : 'not passed yet') : '';
    return {
      kind: work.kind, name: (hi && work.nameHi) || work.name, about: [score, both(work.wpm, work.accuracy), passed].filter(Boolean).join(', '), open: work.open ?? path.split('?')[0],
      // Only a certificate that can be checked has a page of its own, and that stays.
      ...(work.kind === 'certificate' && work.open ? { ends: 'never' } : {}),
    };
  },
  look: async (lang) => {
    const hi = lang === 'hi', times = (n: number) => (hi ? `${plain(n)} बार` : n === 1 ? 'once' : `${plain(n)} times`);
    const [{ rows }, hindi] = await Promise.all([sessionRepository.summaries(owner()), listResults()]);
    const indic = readIndicHistory(), games = readGames(owner());
    // Bests count like on the statistics page: results from before the present way of measuring stay out.
    const sessions = rows.map((row) => ({ at: row.createdAt, wpm: row.metricSummary?.wpm ?? row.summary.wpm, accuracy: row.metricSummary?.inputAccuracy ?? row.summary.accuracy, seconds: row.summary.duration, kind: row.comparisonKey ?? '', good: row.payloadVersion === 'forge-v3' && row.personalBestEligible === true }));
    const fair = sessions.filter((one) => one.good && known(one.wpm));
    const days = new Set([...sessions, ...hindi, ...indic].map(({ at }) => localDateKey(at)));
    const seconds = sessions.reduce((sum, one) => sum + (known(one.seconds) ? one.seconds : 0), 0) + hindi.reduce((sum, one) => sum + one.durationSeconds, 0) + Object.values(games.records).reduce((sum, one) => sum + one.seconds, 0);
    const exams = [
      ...hindi.map((one) => ({ at: one.at, wpm: one.netWpm, accuracy: one.accuracy, passed: one.passed, name: exam(one.presetId, hi), href: `${hi ? '/hi' : ''}/hindi-typing-test` })),
      ...indic.map((one) => {
        const language = INDIC_LANGUAGES.find(({ id }) => id === one.language);
        return { at: one.at, wpm: one.netWpm, accuracy: one.accuracy, passed: one.passed, name: `${language?.name ?? one.language}, ${exam(one.preset, hi)}`, href: (language && LANGUAGE_PAGES[language.id]) ?? '/indian-language-typing-test' };
      }),
    ];
    const played = Object.entries(games.records).flatMap(([key, record]): (Row & { last: string })[] => {
      const [id, variant] = key.split(':'), info = gameInfo(id);
      if (!info || !record.best) return [];
      return [{ name: `${info.name}, ${info.variants.find((one) => one.id === variant)?.label ?? variant}`, last: record.best.at, at: Date.parse(record.best.at), about: `${plain(record.best.score)} ${hi ? 'अंक' : 'points'}, ${both(record.best.wpm, record.best.accuracy)}, ${times(record.runs)}`, href: `/games/${id}?variant=${encodeURIComponent(variant)}` }];
    }).sort((a, b) => (a.last < b.last ? 1 : -1));
    const streak = activeStreak(games);
    return {
      numbers: [
        { label: { en: 'Tests and lessons', hi: 'टेस्ट और पाठ' }, value: plain(sessions.length + hindi.length + indic.length) },
        { label: { en: 'Time practised', hi: 'अभ्यास का समय' }, value: time(seconds, hi) },
        { label: { en: 'Best speed', hi: 'सबसे अच्छी गति' }, value: fair.length ? speed(Math.max(...fair.map((one) => one.wpm))) : '–' },
        { label: { en: 'Days with practice', hi: 'अभ्यास के दिन' }, value: plain(days.size) },
      ],
      report: '/stats',
      note: {
        en: `Results stay until you delete them. The replay of a test is deleted after 90 days.${streak > 1 ? ` You have played for ${streak} days in a row.` : ''}`,
        hi: `नतीजे आपके मिटाने तक रहते हैं। टेस्ट का रीप्ले 90 दिन बाद मिट जाता है।${streak > 1 ? ` आप लगातार ${streak} दिन से खेल रहे हैं।` : ''}`,
      },
      shelves: [
        {
          title: { en: 'Your best results', hi: 'आपके सबसे अच्छे नतीजे' },
          rows: bests(fair, (one) => kindOf(one.kind, hi)).map((one) => ({ name: kindOf(one.kind, hi), at: one.last, about: `${both(one.wpm, one.accuracy)}, ${times(one.n)}`, href: '/stats' })),
          href: '/', open: { en: 'Start a test', hi: 'टेस्ट शुरू करें' },
          empty: { en: 'Finish a typing test, and your best result of each kind stands here.', hi: 'कोई टाइपिंग टेस्ट पूरा करें, हर तरह का आपका सबसे अच्छा नतीजा यहाँ दिखेगा।' },
        },
        {
          title: { en: 'Exams in Hindi and other Indian languages', hi: 'हिंदी और दूसरी भारतीय भाषाओं की परीक्षाएँ' },
          rows: bests(exams, (one) => one.name).map((one) => ({ name: one.name, at: one.last, about: `${both(one.wpm, one.accuracy)}, ${times(one.n)}`, state: verdict(one.passed), href: one.href })),
          href: `${hi ? '/hi' : ''}/hindi-typing-test`, open: { en: 'Hindi exam tests', hi: 'हिंदी परीक्षा टेस्ट' },
          empty: { en: 'No exam test yet. Your best result of each exam stands here, and whether you passed.', hi: 'अभी कोई परीक्षा टेस्ट नहीं। हर परीक्षा का सबसे अच्छा नतीजा यहाँ दिखेगा, और यह भी कि आप पास हुए या नहीं।' },
        },
        {
          title: { en: 'Your game records', hi: 'गेम में आपके रिकॉर्ड' },
          rows: played.map(({ last: _, ...row }) => row),
          href: '/games', open: { en: 'All games', hi: 'सभी गेम' },
          empty: { en: 'Play one of the typing games, and your record stands here.', hi: 'कोई टाइपिंग गेम खेलें, आपका रिकॉर्ड यहाँ दिखेगा।' },
        },
      ],
    };
  },
});

/** On a site without a database of its own everybody practises as the guest of this browser. */
export const desk = deskOf(() => 'guest');
