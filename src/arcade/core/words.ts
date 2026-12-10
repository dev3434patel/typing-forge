import { curatedCommonWords } from '@/lib/content-library';
import type { Rng } from './random';

/**
 * Game vocabulary: the curated common-word pack plus an original list of
 * longer everyday words, so later waves have real 6 to 12 letter targets.
 */
const LONG_WORDS = `
anchor bright castle center circle comet copper corner cosmic cradle crystal
danger desert distant engine falcon filter flight frozen galaxy garden gentle
glider golden harbor hunter island jungle kernel ladder launch legend lights
magnet marble meteor mirror motion nebula needle number orange packet palace
planet pocket portal powder puzzle quartz radar rocket safety saddle signal
silent silver simple sketch socket spiral spring stable status summit sunset
switch symbol tunnel turbine valley vector velvet window winter wonder zenith
balance blanket captain channel circuit climber compass control cyclone diamond
eclipse element evening example feather fortune freedom gravity harvest horizon
journey justice lantern machine mission monitor morning network outpost pattern
phantom pilgrim quantum quarter rainbow reactor rescue rhythm satellite shelter
sparrow station stellar storage thunder tornado tracker trigger upgrade venture
voltage warrior weather whisper airborne alliance aviation backbone blizzard
boundary calendar champion daylight dynamics electric engineer festival firewall
frontier gateway guardian heritage highland homeward keyboard landmark lighthouse
marathon midnight mountain navigator northern overdrive painting paradise password
platform positive practice pressure property resource sapphire skyline software
solution spectrum starlight strategy sunlight terminal thousand together treasure
umbrella universe velocity waterfall wildlife woodland adventure afterglow ambassador
atmosphere breakthrough brilliant celebrate challenge character chocolate community
continent crossroad dandelion discovery education evergreen expedition explorer
fireworks foundation generation hurricane imagination incredible lightning
magnificent marketplace microphone motorcycle observatory orchestra powerhouse
reflection remarkable revolution satellite snowflake spaceship storyteller
submarine telescope thunderbolt timekeeper tournament underground wonderland
`.trim().split(/\s+/);

const BASE = [...new Set([...curatedCommonWords.filter(word => /^[a-z]+$/.test(word)), ...LONG_WORDS])];

export const VOCABULARY: readonly string[] = BASE;

const byLength = new Map<number, string[]>();
for (const word of BASE) {
  const list = byLength.get(word.length) ?? [];
  list.push(word);
  byLength.set(word.length, list);
}

export interface WordRequest {
  minLength: number;
  maxLength: number;
  /** Words must not start with any of these letters (keeps first-letter targeting unambiguous). */
  avoidFirst?: ReadonlySet<string>;
  /** Letters the player is weak on; words containing them are preferred. */
  focus?: readonly string[];
  /** How strongly to prefer focus letters, 0..1. */
  focusBias?: number;
  /** Words to avoid repeating. */
  recent?: ReadonlySet<string>;
}

export function wordsInRange(min: number, max: number): string[] {
  const out: string[] = [];
  for (let length = min; length <= max; length++) out.push(...(byLength.get(length) ?? []));
  return out;
}

export function pickWord(rng: Rng, request: WordRequest): string {
  let pool = wordsInRange(request.minLength, request.maxLength);
  if (pool.length === 0) pool = [...BASE];
  const filtered = pool.filter(word => !request.avoidFirst?.has(word[0]) && !request.recent?.has(word));
  const candidates = filtered.length > 0 ? filtered : pool.filter(word => !request.avoidFirst?.has(word[0]));
  const usable = candidates.length > 0 ? candidates : pool;
  const focus = request.focus ?? [];
  if (focus.length > 0 && rng() < (request.focusBias ?? 0.45)) {
    const focused = usable.filter(word => focus.some(letter => word.includes(letter)));
    if (focused.length > 0) return focused[Math.floor(rng() * focused.length)];
  }
  return usable[Math.floor(rng() * usable.length)];
}

/** A stream of space-separated words for the sprint and wire games. */
export function wordStream(rng: Rng, count: number, focus: readonly string[] = [], maxLength = 8): string {
  const words: string[] = [];
  const recent = new Set<string>();
  for (let index = 0; index < count; index++) {
    const word = pickWord(rng, { minLength: 2, maxLength, focus, focusBias: 0.35, recent });
    words.push(word);
    recent.add(word);
    if (recent.size > 12) recent.delete(words[words.length - 13]);
  }
  return words.join(' ');
}
