import type { HindiResultRecord } from '@/components/hindi/history-store';
import { accuracyMetricLabel, localDateKey, sessionView } from '@/services/history-model';
import type { SessionRecord } from '@/services/session-repository';
import type { Metric, Row } from './periods';

const row = (at: number, v: Row['v']): Row => ({ day: localDateKey(at), hour: new Date(at).getHours(), v });
const finite = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0);

/** Every accepted session, and the Hindi exam tests of this browser. Nothing is scored again: the saved values are only added up. */
export function typingRows(records: readonly SessionRecord[], hindi: readonly HindiResultRecord[] = []): Row[] {
  return [
    ...records.filter(record => record.state !== 'rejected').map(record => {
      const { wpm, accuracy } = sessionView(record);
      return row(record.createdAt, { tests: 1, time: finite(record.summary.duration), wpm, accuracy, characters: finite(record.summary.totalChars), errors: finite(record.summary.errors) });
    }),
    ...hindi.map(result => row(result.at, { tests: 1, time: finite(result.durationSeconds), wpm: result.netWpm, accuracy: result.accuracy })),
  ];
}

const WORDS = {
  en: { time: 'Practice time', tests: 'Tests', wpm: 'Average speed', best: 'Fastest test', accuracy: 'Average accuracy', days: 'Days with practice', characters: 'Characters typed', errors: 'Wrong key presses', h: 'h', min: 'min', s: 's', points: 'points', note: 'All tests, lessons, races and Hindi exam tests together. Averages count longer tests more. To compare speed fairly, choose one kind of test further down.' },
  hi: { time: 'अभ्यास का समय', tests: 'टेस्ट', wpm: 'औसत गति', best: 'सबसे तेज़ टेस्ट', accuracy: 'औसत शुद्धता', days: 'अभ्यास के दिन', characters: 'टाइप किए अक्षर', errors: 'ग़लत दबी कुंजियाँ', h: 'घंटे', min: 'मिनट', s: 'सेकंड', points: 'अंक', note: 'सभी टेस्ट, पाठ, रेस और हिंदी परीक्षा टेस्ट एक साथ। औसत में लंबे टेस्ट का वज़न ज़्यादा है। गति की सही तुलना के लिए नीचे एक ही तरह का टेस्ट चुनें।' },
};

export function typingMetrics(lang: 'en' | 'hi'): { metrics: Metric[]; note: string } {
  const w = WORDS[lang];
  const count = (n: number) => Math.round(n).toLocaleString('en-IN');
  const time = (n: number) => { const min = Math.floor(n / 60); return n < 60 ? `${Math.round(n)} ${w.s}` : min < 60 ? `${min} ${w.min}` : `${Math.floor(min / 60)} ${w.h} ${min % 60} ${w.min}`; };
  const wpm = (n: number) => `${n.toFixed(1)} WPM`;
  return {
    note: w.note,
    metrics: [
      { id: 'time', label: w.time, how: 'sum', show: time, plain: n => n / 60 },
      { id: 'tests', label: w.tests, how: 'sum', show: count },
      { id: 'wpm', label: w.wpm, how: 'mean', weight: 'time', show: wpm },
      { id: 'best', label: w.best, how: 'max', of: 'wpm', show: wpm },
      { id: 'accuracy', label: w.accuracy, how: 'mean', weight: 'time', gap: n => `${n.toFixed(1)} ${w.points}`, show: n => `${accuracyMetricLabel(n)}%` },
      { id: 'days', label: w.days, how: 'days', show: count },
      { id: 'characters', label: w.characters, how: 'sum', show: count },
      { id: 'errors', label: w.errors, how: 'sum', show: count },
    ],
  };
}
