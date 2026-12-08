import { pickAdaptiveWord } from '../director/word-tiers';
import { SeededRandom, hashSeed } from '../engine/random';
import { ORIGINAL_WORDS } from './catalog';

export interface DailyGauntletStages {
  readonly utcDate: string;
  readonly seed: string;
  readonly stages: {
    readonly accuracy: readonly string[];
    readonly speed: readonly string[];
    readonly survival: readonly string[];
  };
}

function assertUtcCalendarDay(utcDateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(utcDateStr)) {
    throw new Error(`Invalid UTC date format: ${utcDateStr}`);
  }
  const parsed = Date.parse(`${utcDateStr}T00:00:00Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== utcDateStr) {
    throw new Error(`Invalid UTC calendar date: ${utcDateStr}`);
  }
  return utcDateStr;
}

export function dailyGauntletSeed(utcDateStr: string): string {
  const validDay = assertUtcCalendarDay(utcDateStr);
  const rngA = new SeededRandom(`SparowType:daily-gauntlet:v1:${validDay}:alpha`);
  const rngB = new SeededRandom(hashSeed(`SparowType:daily-gauntlet:v1:${validDay}:omega`));
  const parts: string[] = [];
  for (let i = 0; i < 4; i++) {
    const wordA = Math.floor(rngA.next() * 0x1_0000_0000) >>> 0;
    const wordB = Math.floor(rngB.next() * 0x1_0000_0000) >>> 0;
    parts.push(wordA.toString(16).padStart(8, '0'), wordB.toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

export function buildDailyGauntletStages(utcDateStr: string, language = 'en'): DailyGauntletStages {
  const seed = dailyGauntletSeed(utcDateStr);
  const rng = new SeededRandom(seed);
  const pickStageWords = (count: number, tier: number): readonly string[] => {
    const words: string[] = [];
    for (let i = 0; i < count; i++) {
      words.push(
        pickAdaptiveWord({
          rng,
          tier,
          language,
          trainWeakKeys: false,
          mode: 'daily',
          recentWords: words.slice(-3),
        }),
      );
    }
    return words;
  };
  return {
    utcDate: utcDateStr,
    seed,
    stages: {
      accuracy: pickStageWords(18, 3),
      speed: pickStageWords(22, 1),
      survival: pickStageWords(24, 2.5),
    },
  };
}

export type DailyStageName = 'accuracy' | 'speed' | 'survival';

export interface DailyGauntletChallenge {
  readonly day: string;
  readonly seed: string;
  readonly text: string;
  readonly stages: DailyGauntletStages['stages'];
  readonly stageBoundaries: readonly [number, number, number];
}

export function utcDate(at = Date.now()): string {
  if (!Number.isFinite(at)) throw new Error('UTC date requires a finite timestamp');
  return new Date(at).toISOString().slice(0, 10);
}

/**
 * §8.3: Synchronous deterministic 3-stage Daily Gauntlet challenge built from `dailyGauntletSeed`.
 * Two clients on the same UTC date always derive the exact same seed and 3-stage word sequence.
 */
export function dailyGauntletChallenge(day: string, language = 'en'): DailyGauntletChallenge {
  const built = buildDailyGauntletStages(day, language);
  const s1 = built.stages.accuracy.length;
  const s2 = s1 + built.stages.speed.length;
  const s3 = s2 + built.stages.survival.length;
  const words = [...built.stages.accuracy, ...built.stages.speed, ...built.stages.survival];
  return {
    day: built.utcDate,
    seed: built.seed,
    text: words.join(' '),
    stages: built.stages,
    stageBoundaries: [s1, s2, s3],
  };
}

/**
 * Maps a word index within a Daily Gauntlet passage onto Stage 1 (Accuracy), Stage 2 (Speed), or Stage 3 (Survival).
 */
export function resolveDailyGauntletStage(
  wordIndex: number,
  totalWords: number,
): { stage: 1 | 2 | 3; name: DailyStageName; label: string } {
  const safeTotal = Math.max(3, totalWords);
  const s1 = safeTotal === 64 ? 18 : Math.max(1, Math.floor(safeTotal / 3));
  const s2 = safeTotal === 64 ? 40 : Math.max(s1 + 1, Math.floor((safeTotal * 2) / 3));
  if (wordIndex < s1) {
    return { stage: 1, name: 'accuracy', label: 'Stage 1/3 — Accuracy' };
  }
  if (wordIndex < s2) {
    return { stage: 2, name: 'speed', label: 'Stage 2/3 — Speed' };
  }
  return { stage: 3, name: 'survival', label: 'Stage 3/3 — Survival' };
}

export async function dailyChallenge(day: string, subtle: Pick<SubtleCrypto, 'digest'> = crypto.subtle): Promise<{ day: string; seed: string; text: string }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day) throw new Error('Invalid UTC day');
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(`SparowType-gauntlet-${day}`));
  const seed = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
  const random = new SeededRandom(seed), words: string[] = [];
  while (words.length < 40) { const word = random.pick(ORIGINAL_WORDS); if (word !== words.at(-1)) words.push(word); }
  return { day, seed, text: words.join(' ') };
}
export function featuredGameIndex(day: string, count: number): number {
  if (!Number.isInteger(count) || count < 1) throw new Error('Featured game pool is empty');
  return new SeededRandom(`featured:${day}`).integer(0, count - 1);
}
