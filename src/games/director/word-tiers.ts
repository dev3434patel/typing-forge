import { areCharsPhysicallyAdjacent, normalizeLayoutId } from '../input/layouts';

/**
 * §9 Word Generation & Tiered Vocabulary.
 *
 * Provenance: Original SparowType editorial compilation (CC0-1.0).
 * Zero words or lists copied from ZType or any external game.
 * All words are NFC-normalized at load time and checked against PROFANITY_BLOCKLIST.
 */

export type WordTier = 1 | 2 | 3 | 4;
export const WORD_TIERS: readonly WordTier[] = [1, 2, 3, 4] as const;

export type WordRunMode = 'casual' | 'ranked' | 'daily';

export interface RandomSource {
  next(): number;
}

export interface IndexedWordEntry {
  readonly word: string;
  readonly lower: string;
  readonly firstChar: string;
  readonly charSet: ReadonlySet<string>;
}

export interface LanguageTieredVocabulary {
  readonly language: string;
  readonly label: string;
  readonly normalization: 'NFC';
  readonly license: 'CC0-1.0';
  readonly tiers: Readonly<Record<WordTier, readonly string[]>>;
  readonly indexedTiers?: Readonly<Record<WordTier, readonly IndexedWordEntry[]>>;
}

export interface PickAdaptiveWordOptions {
  /** Deterministic pseudo-random source (`SeededRandom` or `{ next(): number }`). */
  rng: RandomSource;
  /** Integer tier `1..4` or continuous `wordTierFloat` (`1.0 .. 4.0`). */
  tier: number;
  /** Language key (`'en'` default; falls back to `'en'` if unknown). */
  language?: string;
  /** Remaining first letters of currently live targets on screen. */
  activeFirstLetters?: readonly string[];
  /** Enforce unique starting letters among active targets when candidates exist (default `true`). */
  requireUniqueFirstLetter?: boolean;
  /** Active physical keyboard layout ID for neighbor-key spreading (`'qwerty'` default). */
  layoutId?: string;
  /** Prefer non-adjacent starting keys relative to `activeFirstLetters` (default `true`). */
  avoidAdjacentFirstLetters?: boolean;
  /** Player's weakest keys ordered weakest-first; top 3 are used in casual play. */
  weakKeys?: readonly string[];
  /** Inject one of the top-3 weak keys at target 25% rate in casual play (`false` in ranked/daily). */
  trainWeakKeys?: boolean;
  /** Run mode: `'ranked'` and `'daily'` force weak-key injection to `0%`. */
  mode?: WordRunMode;
  /** Target weak-key rate in casual play when `trainWeakKeys` is enabled (default `0.25`). */
  targetWeakKeyRate?: number;
  /** Optional recently spawned words to avoid immediate back-to-back duplicates. */
  recentWords?: readonly string[];
}

export const TARGET_WEAK_KEY_RATE = 0.25;

/**
 * Strict profanity, slur, and explicit-term blocklist (normalized lowercase ASCII/NFKC forms).
 * Checked against every shipped vocabulary entry and exposed for Gate 6 verification.
 */
export const PROFANITY_BLOCKLIST: ReadonlySet<string> = new Set([
  'anal',
  'anus',
  'arse',
  'ass',
  'asshole',
  'bastard',
  'beaner',
  'bitch',
  'bitches',
  'blowjob',
  'bollock',
  'boner',
  'boob',
  'boobs',
  'bugger',
  'buttplug',
  'chink',
  'clit',
  'cock',
  'cocks',
  'coon',
  'crap',
  'cum',
  'cunt',
  'cunts',
  'damn',
  'dick',
  'dildo',
  'dyke',
  'fag',
  'faggot',
  'fags',
  'feck',
  'fellate',
  'fuck',
  'fucked',
  'fucker',
  'fucking',
  'fucks',
  'goddamn',
  'gook',
  'handjob',
  'hell',
  'homo',
  'horny',
  'jerkoff',
  'jizz',
  'kike',
  'knobend',
  'labia',
  'muff',
  'nazi',
  'negro',
  'nigga',
  'nigger',
  'niggers',
  'penis',
  'piss',
  'poop',
  'porn',
  'prick',
  'pube',
  'pussy',
  'queef',
  'rape',
  'rapist',
  'retard',
  'scrotum',
  'semen',
  'sex',
  'shag',
  'shit',
  'shits',
  'shitty',
  'skank',
  'slut',
  'sluts',
  'smegma',
  'spic',
  'spunk',
  'tit',
  'tits',
  'titty',
  'tosser',
  'turd',
  'twat',
  'vagina',
  'vulva',
  'wank',
  'wanker',
  'wetback',
  'whore',
  'whores',
]);

const SEVERE_SUBSTRING_SLURS: readonly string[] = [
  'fuck',
  'shit',
  'bitch',
  'cunt',
  'nigger',
  'nigga',
  'faggot',
  'kike',
  'wetback',
  'whore',
];

/**
 * Checks whether a candidate word matches `PROFANITY_BLOCKLIST` (exact NFKC token or severe slur stem).
 */
export function containsBlockedTerm(word: string): boolean {
  const normalized = word.normalize('NFKC').trim().toLowerCase();
  if (!normalized) return false;
  if (PROFANITY_BLOCKLIST.has(normalized)) return true;
  const alphaOnly = normalized.replace(/[^a-z]/g, '');
  if (alphaOnly && PROFANITY_BLOCKLIST.has(alphaOnly)) return true;
  for (const stem of SEVERE_SUBSTRING_SLURS) {
    if (alphaOnly.includes(stem)) return true;
  }
  return false;
}

const RARE_ENGLISH_LETTERS = new Set(['j', 'q', 'x', 'z', 'k', 'v']);

/**
 * Awkward English keyboard bigrams (same-finger vertical jumps and pinky/ring contortions).
 */
const AWKWARD_BIGRAMS = new Set([
  'az', 'za', 'sx', 'xs', 'dc', 'cd', 'fv', 'vf', 'gb', 'bg',
  'hn', 'nh', 'jm', 'mj', 'qw', 'wq', 'xz', 'zx', 'zq', 'qz',
  'kp', 'pk', 'mn', 'nm', 'br', 'rb', 'ce', 'ec', 'nu', 'un',
  'mu', 'um', 'my', 'ym', 'ny', 'yn', 'rv', 'vr', 'tv', 'vt',
  'sw', 'ws', 'de', 'ed', 'fr', 'rf', 'gt', 'tg', 'ju', 'uj',
  'ki', 'ik', 'lo', 'ol', 'aq', 'qa',
]);

const segmenterCache = new Map<string, Intl.Segmenter>();

export function splitGraphemes(text: string, language = 'en'): string[] {
  const nfc = text.normalize('NFC');
  if (typeof Intl.Segmenter === 'function') {
    let seg = segmenterCache.get(language);
    if (!seg) {
      seg = new Intl.Segmenter(language, { granularity: 'grapheme' });
      if (segmenterCache.size >= 16) {
        const oldest = segmenterCache.keys().next().value;
        if (oldest !== undefined) segmenterCache.delete(oldest);
      }
      segmenterCache.set(language, seg);
    }
    return Array.from(seg.segment(nfc), (part) => part.segment);
  }
  return nfc.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];
}

export function rareLetterCount(word: string): number {
  let count = 0;
  for (const ch of splitGraphemes(word.toLowerCase())) {
    if (RARE_ENGLISH_LETTERS.has(ch)) count++;
  }
  return count;
}

export function computeBigramAwkwardness(word: string): number {
  const chars = splitGraphemes(word.toLowerCase());
  if (chars.length < 2) return 0;
  let awkward = 0;
  for (let i = 0; i < chars.length - 1; i++) {
    const pair = chars[i] + chars[i + 1];
    if (AWKWARD_BIGRAMS.has(pair)) awkward += 1;
    else if (chars[i] === chars[i + 1]) awkward += 0.35;
  }
  return awkward / (chars.length - 1);
}

/**
 * Computes a continuous lexical difficulty score combining grapheme length,
 * bigram awkwardness, and rare-letter count (§9).
 */
export function scoreWordDifficulty(word: string): number {
  const units = splitGraphemes(word);
  const lengthScore = Math.max(0, units.length - 3) * 1.0;
  const awkwardScore = computeBigramAwkwardness(word) * 2.4;
  const rareScore = rareLetterCount(word) * 0.75;
  return lengthScore + awkwardScore + rareScore;
}

/**
 * Classifies an English word into Tiers 1..4 based on length and lexical awkwardness.
 */
export function classifyWordTier(word: string): WordTier {
  const len = splitGraphemes(word).length;
  const score = scoreWordDifficulty(word);
  if (len <= 4 && score <= 2.3) return 1;
  if (len <= 6 && score <= 4.4) return 2;
  if (len <= 8 && score <= 6.8) return 3;
  return 4;
}

function sanitizeTierWords(rawWords: readonly string[], language = 'en'): readonly string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of rawWords) {
    const word = raw.normalize('NFC').trim();
    if (!word) continue;
    if (containsBlockedTerm(word)) {
      throw new Error(`Blocked term detected in vocabulary initialization: ${word}`);
    }
    const key = word.toLocaleLowerCase(language);
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(word);
    }
  }
  return Object.freeze(clean);
}

// Tier 1: High-frequency short English words (3-4 chars), smooth rhythms, diverse initial letters.
const EN_TIER_1_RAW: readonly string[] = [
  'air', 'arc', 'arm', 'art', 'ash', 'ask', 'aqua', 'apex', 'axis',
  'band', 'bank', 'bark', 'base', 'bay', 'beam', 'bird', 'blue',
  'calm', 'camp', 'cape', 'card', 'care', 'cart', 'cast', 'clay', 'coal', 'coat', 'code', 'coil', 'coin', 'cold', 'core', 'corn', 'cove',
  'dawn', 'deal', 'dean', 'dear', 'deck', 'deer', 'desk', 'dial', 'disk', 'dock', 'dome', 'door', 'down', 'draw', 'drum', 'dual', 'dune', 'dusk', 'dust',
  'each', 'earl', 'earn', 'ease', 'east', 'echo', 'edge', 'even',
  'face', 'fact', 'fair', 'fall', 'fame', 'farm', 'fast', 'fate', 'fear', 'fern', 'file', 'fill', 'film', 'find', 'fine', 'fire', 'firm', 'fish', 'flag', 'flat', 'flow', 'flux', 'foam', 'fold', 'folk', 'food', 'ford', 'form', 'fort', 'free', 'from', 'fuel', 'full', 'fund', 'fuse',
  'gain', 'gale', 'game', 'gate', 'gaze', 'gear', 'gift', 'glad', 'glow', 'goal', 'gold', 'good', 'gray', 'grid', 'grin', 'grow', 'gulf',
  'hail', 'hair', 'half', 'hall', 'hand', 'hard', 'harm', 'hawk', 'haze', 'head', 'heal', 'hear', 'heat', 'helm', 'herd', 'here', 'hero', 'high', 'hill', 'hint', 'hold', 'home', 'hook', 'horn', 'host', 'hour', 'hull', 'hunt',
  'icon', 'idea', 'idle', 'inch', 'into', 'iron', 'isle', 'item',
  'jade', 'join', 'just',
  'keen', 'kind', 'king', 'kite', 'knot', 'know',
  'lace', 'lake', 'land', 'lane', 'lark', 'last', 'late', 'lava', 'lawn', 'lead', 'leaf', 'lean', 'left', 'lens', 'life', 'lift', 'like', 'lime', 'line', 'link', 'lion', 'list', 'live', 'load', 'loan', 'lock', 'loft', 'long', 'look', 'lord', 'lore', 'lost', 'loud', 'luck', 'lung', 'lynx',
  'main', 'make', 'mark', 'mask', 'mast', 'mate', 'math', 'maze', 'meal', 'mean', 'meet', 'melt', 'mend', 'menu', 'mesa', 'mesh', 'mild', 'mile', 'mill', 'mind', 'mine', 'mint', 'mist', 'mode', 'moon', 'more', 'moss', 'most', 'myth',
  'nail', 'name', 'near', 'neat', 'neck', 'need', 'neon', 'nest', 'next', 'nice', 'nine', 'node', 'none', 'noon', 'norm', 'note',
  'oath', 'once', 'only', 'onyx', 'open', 'oral', 'ours', 'oval',
  'pace', 'palm', 'park', 'path', 'peak', 'pine', 'plan', 'port', 'pure',
  'quad', 'quip', 'quiz',
  'race', 'raft', 'rail', 'rain', 'rank', 'rare', 'rate', 'read', 'real', 'reed', 'reef', 'reel', 'rein', 'rent', 'rest', 'rice', 'rich', 'ride', 'rift', 'ring', 'rise', 'risk', 'road', 'roam', 'rock', 'role', 'roll', 'roof', 'room', 'root', 'rose', 'rule', 'rush',
  'safe', 'sage', 'sail', 'salt', 'same', 'sand', 'scan', 'seal', 'seam', 'seat', 'seed', 'seek', 'self', 'send', 'sent', 'side', 'sign', 'silk', 'sing', 'sink', 'site', 'skin', 'slim', 'slot', 'slow', 'snow', 'soar', 'soft', 'soil', 'sole', 'some', 'song', 'soon', 'sort', 'soul', 'star', 'stay', 'stem', 'stir', 'suit', 'sure', 'surf', 'swan', 'swim',
  'tail', 'take', 'tale', 'talk', 'tall', 'tame', 'tank', 'task', 'team', 'tear', 'tell', 'tend', 'tent', 'term', 'test', 'text', 'than', 'that', 'them', 'then', 'thin', 'this', 'tide', 'tier', 'tile', 'time', 'tint', 'tiny', 'tire', 'toil', 'tone', 'tool', 'tour', 'town', 'tram', 'tree', 'trek', 'trim', 'trio', 'true', 'tune', 'turf', 'turn', 'twin',
  'unit', 'unto', 'urge', 'user',
  'vale', 'vast', 'vein', 'vent', 'view', 'vine',
  'wade', 'wait', 'wake', 'walk', 'wall', 'warm', 'warn', 'wave', 'weak', 'wear', 'week', 'well', 'west', 'what', 'when', 'wide', 'wild', 'will', 'wind', 'wing', 'wire', 'wise', 'wish', 'with', 'wolf', 'wood', 'word', 'work',
  'yard', 'yarn', 'year', 'yoke', 'your',
  'zeal', 'zero', 'zinc', 'zone', 'zoom',
];

// Tier 2: Moderate-frequency 5-6 char stems, balanced consonant transitions.
const EN_TIER_2_RAW: readonly string[] = [
  'acorn', 'active', 'aerial', 'anchor', 'antler', 'arcade', 'archon', 'arctic', 'armory', 'ascent', 'astral', 'atomic', 'aurora', 'autumn', 'avenue',
  'beacon', 'breeze', 'bridge', 'bronze',
  'canyon', 'castle', 'cedar', 'center', 'chime', 'chorus', 'cipher', 'circle', 'clear', 'cloud', 'coast', 'comet', 'coral', 'cortex', 'cosmos', 'craft', 'crater', 'crest', 'custom',
  'delta', 'desert', 'detail', 'device', 'direct', 'domain', 'dragon', 'drift', 'dynamo',
  'earth', 'effort', 'ember', 'energy', 'engine', 'equal', 'escape',
  'falcon', 'fathom', 'field', 'filter', 'finale', 'flare', 'flight', 'fluent', 'focus', 'forest', 'forge', 'format', 'fossil', 'frame', 'freeze', 'frost', 'fusion', 'future',
  'galaxy', 'garden', 'garnet', 'gather', 'gentle', 'geyser', 'glade', 'glaze', 'global', 'golden', 'grain', 'gravel', 'green', 'grove', 'guitar',
  'harbor', 'haven', 'hazard', 'header', 'hearth', 'helium', 'helmet', 'helix', 'herald', 'hollow', 'honest', 'hunter',
  'icicle', 'impact', 'index', 'indigo', 'inland', 'inlet', 'insect', 'inside', 'invent', 'island', 'ivory',
  'jacket', 'jasper', 'jigsaw', 'jungle',
  'kernel', 'kettle', 'kindle', 'knight',
  'lagoon', 'lancer', 'launch', 'laurel', 'ledger', 'legend', 'letter', 'lichen', 'light', 'linear', 'linen', 'liquid', 'listen', 'lizard', 'locket', 'lumen', 'lunar',
  'magnet', 'mantle', 'manual', 'maple', 'margin', 'marine', 'market', 'matrix', 'meadow', 'medium', 'melody', 'memory', 'mental', 'mentor', 'meteor', 'method', 'metric', 'middle', 'mirror', 'modern', 'module', 'moment', 'motion', 'motive', 'museum', 'mystic',
  'narrow', 'native', 'nature', 'nebula', 'nectar', 'needle', 'neural', 'nickel', 'night', 'normal', 'north', 'notice', 'notion', 'nozzle',
  'ocean', 'octave', 'offset', 'onward', 'opaque', 'optics', 'option', 'oracle', 'orange', 'orbit', 'orchid', 'origin', 'outlet', 'oxygen', 'oyster', 'ozone',
  'packet', 'palace', 'parade', 'patrol', 'pearl', 'pencil', 'period', 'photon', 'phrase', 'pillar', 'pilot', 'pixel', 'planet', 'plaque', 'plasma', 'pocket', 'portal', 'prism', 'prize', 'pulse',
  'quarry', 'quartz', 'quasar', 'quiet', 'quiver',
  'radial', 'radius', 'random', 'ranger', 'rapid', 'raptor', 'ravine', 'reason', 'record', 'reflex', 'reform', 'refuge', 'region', 'relate', 'relay', 'relief', 'remedy', 'remote', 'render', 'repair', 'repeat', 'report', 'rescue', 'resist', 'resort', 'result', 'retain', 'retina', 'return', 'reveal', 'reward', 'rhythm', 'ridge', 'ripple', 'rising', 'ritual', 'river', 'rocket', 'roster', 'rotate', 'router', 'runway', 'rustic',
  'safari', 'safety', 'sailor', 'salmon', 'sample', 'scalar', 'schema', 'school', 'scribe', 'scroll', 'search', 'season', 'second', 'secret', 'sector', 'secure', 'select', 'sensor', 'sentry', 'sequel', 'serene', 'serial', 'server', 'settle', 'shadow', 'shield', 'shore', 'shower', 'signal', 'silent', 'silica', 'silver', 'simple', 'single', 'siren', 'sketch', 'slate', 'slider', 'smooth', 'socket', 'sodium', 'solar', 'solemn', 'solid', 'sonata', 'sonic', 'source', 'spark', 'sphere', 'spiral', 'spirit', 'spring', 'sprint', 'square', 'stable', 'stance', 'starry', 'statue', 'status', 'steady', 'stereo', 'stitch', 'stone', 'stream', 'street', 'strict', 'stride', 'strike', 'string', 'strong', 'studio', 'sturdy', 'stylus', 'subtle', 'sudden', 'suffix', 'sulfur', 'summer', 'summit', 'sunset', 'switch', 'syntax', 'system',
  'tablet', 'tackle', 'tactic', 'talent', 'tandem', 'target', 'temple', 'tender', 'tensor', 'tether', 'thread', 'thrive', 'thrust', 'ticket', 'timber', 'tissue', 'titan', 'toggle', 'token', 'topaz', 'torch', 'torque', 'totem', 'toward', 'tower', 'tracer', 'trail', 'travel', 'treaty', 'tremor', 'trench', 'triple', 'trophy', 'tundra', 'tunnel', 'turret', 'turtle', 'twelve', 'twenty', 'twist',
  'umbra', 'unfold', 'unison', 'united', 'unlock', 'update', 'upland', 'upward', 'urgent', 'useful', 'utmost', 'utopia',
  'valley', 'valor', 'value', 'vector', 'velvet', 'vendor', 'vertex', 'vessel', 'vision', 'visual', 'vortex', 'voyage',
  'walnut', 'wander', 'warden', 'warmth', 'wealth', 'weaver', 'weight', 'wharf', 'widget', 'willow', 'window', 'winner', 'winter', 'wisdom', 'wizard', 'wonder', 'wooden', 'worker', 'worthy', 'wreath', 'wrench', 'writer',
  'xenon', 'xylem',
  'yacht', 'yarrow', 'yearly', 'yellow', 'yonder',
  'zenith', 'zephyr', 'zigzag', 'zircon', 'zodiac',
];

// Tier 3: 7-8 char words with denser consonant clusters, rare letters, and compound bigrams.
const EN_TIER_3_RAW: readonly string[] = [
  'acoustic', 'adapter', 'airlock', 'alchemy', 'almanac', 'altitude', 'amalgam', 'ambient', 'amplify', 'anagram', 'analyst', 'android', 'angular', 'antenna', 'aperture', 'aquifer', 'archive', 'artesian', 'artifact', 'asteroid', 'audible', 'augment', 'aviator', 'awkward', 'azimuth',
  'balance', 'banquet', 'barrier', 'bastion', 'battery', 'bedrock', 'beneath', 'breaker',
  'cabinet', 'caliber', 'cascade', 'catalyst', 'central', 'ceramic', 'chamber', 'channel', 'charter', 'circuit', 'citadel', 'clarity', 'climate', 'cluster', 'coaster', 'collect', 'command', 'compass', 'complex', 'compose', 'compute', 'concept', 'conduct', 'conduit', 'confirm', 'connect', 'conquer', 'console', 'contact', 'contain', 'content', 'context', 'contour', 'control', 'convert', 'corvette', 'counter', 'courage', 'crimson', 'crucible', 'crystal', 'culture', 'current', 'cushion', 'cyclone',
  'decimal', 'declare', 'decrypt', 'default', 'defense', 'deliver', 'density', 'descent', 'desktop', 'destiny', 'diagram', 'diamond', 'digital', 'diorama', 'display', 'distant', 'dolphin', 'dormant', 'dynamic',
  'eclipse', 'edition', 'element', 'elevate', 'emerald', 'emperor', 'encrypt', 'endless', 'enforce', 'enhance', 'enquire', 'entropy', 'episode', 'equator', 'equinox', 'erosion', 'essence', 'eternal', 'evening', 'evident', 'examine', 'example', 'exhaust', 'exhibit', 'expanse', 'explain', 'explore', 'express', 'extract', 'extreme',
  'factory', 'feature', 'fiction', 'fifteen', 'finance', 'finding', 'fixture', 'fletch', 'flicker', 'fluoride', 'flutter', 'foremost', 'formula', 'fortune', 'forward', 'foundry', 'fractal', 'fragment', 'freedom', 'freight', 'frequent', 'friction', 'frontier', 'fulcrum', 'furnace', 'further',
  'gallery', 'garment', 'gateway', 'gazelle', 'general', 'genesis', 'genuine', 'geology', 'gesture', 'glacier', 'glimmer', 'gondola', 'granite', 'graphic', 'gravity', 'greater', 'gridiron', 'guidance',
  'habitat', 'halcyon', 'harbour', 'harmony', 'harvest', 'heading', 'healthy', 'heather', 'hexagon', 'highway', 'history', 'hologram', 'horizon', 'hundred', 'hydrate',
  'iceberg', 'igneous', 'imagine', 'immense', 'implant', 'imprint', 'improve', 'impulse', 'include', 'indexed', 'inertia', 'initial', 'inquire', 'insight', 'inspect', 'install', 'instant', 'integer', 'interim', 'inverse', 'isolate', 'isotope',
  'javelin', 'journal', 'journey', 'jubilee', 'justice',
  'keynote', 'kinetic', 'kingdom', 'kitchen', 'krypton',
  'landing', 'lantern', 'lateral', 'lattice', 'leading', 'learned', 'lecture', 'lexicon', 'liberty', 'library', 'lineage', 'literal', 'locator', 'logical', 'lookout', 'loyalty',
  'machine', 'magenta', 'magnify', 'manager', 'mandate', 'manifest', 'mariner', 'marquee', 'marshal', 'massive', 'maximum', 'measure', 'medical', 'mercury', 'message', 'methane', 'mineral', 'minimal', 'minimum', 'miracle', 'mission', 'mixture', 'modular', 'monarch', 'monitor', 'monolith', 'monsoon', 'montage', 'morning', 'musical', 'mustard', 'mystery',
  'natural', 'neither', 'network', 'neutral', 'neutron', 'nominal', 'northern', 'notable', 'nothing', 'novelty', 'nuclear', 'nucleus', 'numeral',
  'obelisk', 'obscure', 'observe', 'octagon', 'odyssey', 'offense', 'officer', 'olympic', 'ongoing', 'opacity', 'operate', 'opinion', 'optical', 'optimal', 'orbital', 'orchard', 'organic', 'outcome', 'outline', 'outpost', 'outside', 'overall', 'oxidize',
  'package', 'paradox', 'passage', 'pattern', 'phantom', 'phoenix', 'physics', 'pioneer', 'plateau', 'polygon', 'precise', 'predict', 'prelude', 'prepare', 'present', 'primary', 'process', 'profile', 'program', 'project', 'promise', 'protect',
  'quantum', 'quarter', 'quartet', 'quicken', 'quinine', 'quixotic', 'quotient',
  'radiant', 'radical', 'railway', 'rainbow', 'reactor', 'reading', 'reality', 'rebuild', 'receipt', 'receive', 'recover', 'recruit', 'reflect', 'regular', 'related', 'release', 'reliant', 'remnant', 'removal', 'renewal', 'replace', 'replica', 'request', 'require', 'reserve', 'resolve', 'respect', 'respond', 'restore', 'retreat', 'reunion', 'revenue', 'reverse', 'revolve', 'rhombus', 'routine', 'rupture',
  'sanctum', 'scanner', 'scatter', 'science', 'scratch', 'section', 'segment', 'seismic', 'seminar', 'sensory', 'sequence', 'service', 'session', 'setting', 'seventh', 'shelter', 'shimmer', 'shuttle', 'silence', 'silicon', 'similar', 'simplex', 'sincere', 'skyline', 'society', 'solstice', 'special', 'spectra', 'spindle', 'sponsor', 'squadron', 'stadium', 'standard', 'station', 'stature', 'stellar', 'stencil', 'storage', 'strange', 'stretch', 'student', 'subject', 'sublime', 'subzero', 'success', 'summary', 'sunbeam', 'support', 'surface', 'surplus', 'sustain', 'swallow', 'symptom', 'synapse', 'synergy',
  'tableau', 'tactile', 'tangent', 'tarnish', 'teacher', 'telecom', 'tempest', 'tension', 'terrace', 'terrain', 'textile', 'texture', 'theater', 'theorem', 'thermal', 'thistle', 'thought', 'through', 'thunder', 'titanium', 'tonight', 'topsoil', 'tornado', 'towards', 'tracker', 'traffic', 'transit', 'tribute', 'trigger', 'triumph', 'trouble', 'turbine', 'twilight', 'typhoon',
  'ultimate', 'umbrage', 'unicorn', 'uniform', 'unitary', 'unknown', 'unusual', 'upgrade', 'upright', 'upswing', 'utility', 'utilize',
  'vacancy', 'valiant', 'vanguard', 'vantage', 'variety', 'vehicle', 'venture', 'verdict', 'version', 'veteran', 'vibrant', 'victory', 'village', 'vintage', 'virtual', 'visible', 'voltage', 'voyager',
  'warlock', 'warrant', 'wayward', 'weather', 'website', 'welcome', 'western', 'whisper', 'whistle', 'wildfire', 'windfall', 'witness', 'workout', 'wrestle', 'writing', 'wrought',
  'xylitol',
  'yardage', 'yearning',
  'zealous', 'zeppelin', 'ziggurat', 'zoology',
];

// Tier 4: 9-12 char technical/literary words with multi-syllable stretches and awkward bigrams.
const EN_TIER_4_RAW: readonly string[] = [
  'abundance', 'accelerate', 'accordion', 'accurate', 'acoustics', 'adaptation', 'adventure', 'aerospace', 'afterglow', 'aggregate', 'algorithm', 'alignment', 'alligator', 'allowance', 'altimeter', 'amplitudes', 'analytics', 'anchorage', 'animation', 'announcer', 'antiquity', 'apparatus', 'architect', 'armadillo', 'armistice', 'aromatherapy'.slice(0, 12), 'articulate', 'ascendant', 'assembler', 'astronomy', 'asymmetry', 'atmosphere', 'attribute', 'authentic', 'automated', 'avalanche', 'awakening',
  'backstage', 'bandwidth', 'barometer', 'benchmark', 'blueprint', 'broadcast',
  'calibrate', 'capacitor', 'cartridge', 'cathedral', 'celestial', 'centurion', 'challenge', 'character', 'chevalier', 'chronicle', 'circulate', 'classical', 'clearance', 'clockwork', 'coalition', 'cognitive', 'coherence', 'collector', 'collision', 'commander', 'committee', 'companion', 'component', 'composite', 'computing', 'centricity', 'concierge', 'condition', 'conductor', 'configure', 'confluence', 'congruent', 'conjecture', 'connected', 'consensus', 'construct', 'container', 'continent', 'continuum', 'converter', 'coordinate', 'corollary', 'correlate', 'cosmology', 'counselor', 'countdown', 'craftsman', 'criterion', 'crosshair', 'crossroad', 'crosswind', 'crystalline', 'cultivate', 'curvature', 'cybernetic',
  'dashboard', 'decathlon', 'decelerate', 'dedicated', 'deduction', 'deflector', 'delineate', 'departure', 'dependent', 'detection', 'determine', 'developer', 'deviation', 'diagnosis', 'dielectric', 'different', 'diffusion', 'dimension', 'direction', 'directory', 'discovery', 'dispatch', 'dispersion', 'displayed', 'dissipate', 'distances', 'distortion', 'divergent', 'dominance', 'downstream', 'dragonfly', 'dynamical',
  'eccentric', 'ecosystem', 'education', 'effective', 'efficient', 'elaborate', 'electrode', 'electrons', 'elevation', 'eliminate', 'eloquence', 'emergence', 'empirical', 'enclosure', 'encounter', 'encrypted', 'endeavour', 'endurance', 'energetic', 'engineer', 'enlighten', 'enterprise', 'epicenter', 'ephemeral', 'equipment', 'equipoise', 'equivalent', 'essential', 'establish', 'estimated', 'euclidean', 'evaporate', 'evergreen', 'evolution', 'exactness', 'excavator', 'exception', 'excursion', 'execution', 'exemplary', 'existence', 'expansion', 'expedition', 'experience', 'experiment', 'expertise', 'explained', 'extension', 'extractor',
  'fabricate', 'facsimile', 'feldspar', 'fibonacci', 'filament', 'filtering', 'firestorm', 'firmament', 'firsthand', 'flagstone', 'flashback', 'fledgling', 'fluctuate', 'footprint', 'forbearer', 'forecast', 'forefront', 'formation', 'formulate', 'fortitude', 'fortunate', 'foundation', 'fractional', 'framework', 'franchise', 'frequency', 'frontline', 'fulminate', 'functions', 'furniture',
  'galvanize', 'gathering', 'generator', 'geography', 'geometric', 'germinate', 'glassware', 'glittering', 'globalize', 'gossamer', 'governing', 'gradation', 'gradients', 'grandiose', 'graphical', 'gratitude', 'gravitate', 'greenhouse', 'groundwork', 'guarantee', 'guardian', 'guideline', 'gyroscope',
  'hailstorm', 'handcraft', 'handshake', 'harmonics', 'harvester', 'headlight', 'headphone', 'heartland', 'heliostat', 'hemisphere', 'heritage', 'heuristic', 'hibernate', 'hierarchy', 'highlight', 'hinterland', 'histogram', 'homestead', 'honeycomb', 'hourglass', 'household', 'hurricane', 'hydraulic', 'hyperbola', 'hypothesis',
  'identical', 'ignition', 'illuminate', 'imaginary', 'immediate', 'immutable', 'impedance', 'implement', 'important', 'impressive', 'inception', 'inclusion', 'increment', 'indelible', 'indicator', 'induction', 'industrial', 'inference', 'infinite', 'influence', 'informant', 'ingenious', 'inherent', 'initiator', 'injection', 'inkwell', 'innovator', 'inorganic', 'inquisitor', 'inscribed', 'insertion', 'insulator', 'integrate', 'integrity', 'intellect', 'intensity', 'intention', 'intercept', 'interface', 'interior', 'interlock', 'interpret', 'intersect', 'interval', 'intrinsic', 'introduce', 'intuition', 'invariant', 'invention', 'inventory', 'inversion', 'invisible', 'ionosphere', 'iridescent', 'ironworks', 'irregular', 'isolation', 'isometric', 'iteration',
  'jetstream', 'journalism', 'juxtapose', 'juxtaposed',
  'kaleidoscope', 'kilometer', 'kinematics', 'knowledge',
  'labyrinth', 'lakeshore', 'landscape', 'launchpad', 'leadership', 'legendary', 'legitimate', 'levitation', 'librarian', 'lightyear', 'limestone', 'linearity', 'listening', 'literature', 'lithium', 'livelihood', 'localized', 'locomotion', 'logarithm', 'logistics', 'longevity', 'longitude', 'luminance',
  'machinery', 'magnesium', 'magnetism', 'magnitude', 'mainframe', 'majestic', 'malachite', 'mandatory', 'maneuver', 'manhattan', 'manifesto', 'marigold', 'marketing', 'masterful', 'materials', 'matriarch', 'maximizer', 'meanwhile', 'measuring', 'mechanics', 'mechanism', 'medallion', 'mediation', 'megahertz', 'melodious', 'memoranda', 'mercurial', 'meridians', 'messenger', 'metabolic', 'metallurgy', 'meteorite', 'methodical', 'metronome', 'microchip', 'microphone', 'microscope', 'microwave', 'milestone', 'millimeter', 'mineralogy', 'miniature', 'miraculous', 'moderator', 'modernize', 'modulate', 'molecular', 'monastery', 'monochrome', 'monogram', 'monolithic', 'monotonic', 'moonlight', 'mountains', 'multitude', 'municipal', 'mythology',
  'narrative', 'namespace', 'naturalist', 'navigate', 'navigator', 'necessary', 'necklaces', 'negotiate', 'neighbour', 'neolithic', 'networked', 'neutralize', 'nightfall', 'nightmare', 'nitrogen', 'nobleman', 'nocturnal', 'nominated', 'nonlinear', 'normalize', 'northeast', 'northwest', 'nostalgia', 'notations', 'nourished', 'novelist', 'nucleation', 'numerical', 'nutrition',
  'objective', 'obligated', 'observant', 'obsidian', 'obstacles', 'occasion', 'occupancy', 'octahedron', 'odometer', 'offshore', 'olivewood', 'ombudsman', 'omnivore', 'oncoming', 'operating', 'operation', 'orchestra', 'ordinance', 'organizer', 'orientate', 'originate', 'ornaments', 'orthodox', 'oscillate', 'otherwise', 'outskirts', 'outspoken', 'overdrive', 'overflow', 'overgrown', 'overlook', 'overnight', 'overpower', 'oversight', 'overtake', 'overture', 'oxidation',
  'parachute', 'parameter', 'partition', 'pathfinder', 'peninsula', 'perimeter', 'perpetual', 'phenomena', 'photonics', 'planetary', 'pneumatic', 'polarizer', 'porcelain', 'potential', 'precision', 'principle', 'processor', 'propeller', 'prototype', 'proximity',
  'quadrature', 'quadruple', 'qualifier', 'quantized', 'quarantine', 'quartzite', 'quicksand', 'quicksilver', 'quintuple',
  'radiation', 'rainstorm', 'reasoning', 'receiving', 'reception', 'recognize', 'rectangle', 'recursion', 'reference', 'reflection', 'refraction', 'regulator', 'renewable', 'repertoire', 'replicate', 'reservoir', 'resilience', 'resistance', 'resolution', 'resonance', 'resources', 'retention', 'retrieval',
  'satellite', 'schematic', 'sculpture', 'secondary', 'selection', 'semaphore', 'sensitive', 'separator', 'sequencer', 'signature', 'simulator', 'singleton', 'situation', 'snowflake', 'solitaire', 'spacecraft', 'spherical', 'spotlight', 'stability', 'stainless', 'starlight', 'statement', 'structure', 'submarine', 'substance', 'substrate', 'supernova', 'symmetric', 'synthesis',
  'telemetry', 'telescope', 'temporary', 'threshold', 'timepiece', 'tolerance', 'topography', 'tourniquet', 'trajectory', 'transform', 'transient', 'transistor', 'translate', 'transport', 'trapezoid', 'turbulence', 'turquoise',
  'ultrasound', 'uncharted', 'underwater', 'universal', 'upwelling',
  'validation', 'variation', 'vectorial', 'vibration', 'viewpoint', 'viscosity', 'visualize', 'volunteer',
  'warehouse', 'waterfall', 'watershed', 'wavelength', 'whirlpool', 'wilderness', 'windshield', 'workbench',
  'xenolith', 'xylophone',
  'yesterday',
  'zealously', 'zirconium',
];

const ES_TIERS: Readonly<Record<WordTier, readonly string[]>> = {
  1: sanitizeTierWords(['agua', 'aire', 'alma', 'alto', 'amor', 'arco', 'arte', 'azul', 'bajo', 'base', 'bien', 'boca', 'cada', 'casi', 'cero', 'cielo', 'como', 'cosa', 'dato', 'debe', 'dice', 'doce', 'duda', 'ecos', 'edad', 'eje', 'faro', 'fase', 'flor', 'foco', 'frio', 'gato', 'giro', 'gota', 'gris', 'guia', 'hace', 'hilo', 'hoja', 'hora', 'idea', 'isla', 'jefe', 'joya', 'jugo', 'lado', 'lago', 'leer', 'lejos', 'luna', 'luz', 'mano', 'mapa', 'mar', 'mesa', 'meta', 'modo', 'nada', 'nave', 'nexo', 'nido', 'nota', 'nube', 'obra', 'ocho', 'ola', 'onda', 'oro', 'paso', 'paz', 'pico', 'piel', 'plan', 'poco', 'polo', 'puro', 'que', 'raiz', 'rama', 'rayo', 'red', 'reto', 'rio', 'roca', 'rojo', 'rosa', 'ruta', 'sala', 'sano', 'seda', 'seis', 'sol', 'solo', 'suma', 'taza', 'tela', 'tema', 'tipo', 'todo', 'tono', 'tren', 'tres', 'uno', 'uso', 'vale', 'vela', 'vida', 'vino', 'vivo', 'voz', 'yate', 'zona'], 'es'),
  2: sanitizeTierWords(['abierto', 'accion', 'activo', 'altura', 'ambito', 'anillo', 'arbol', 'arena', 'avance', 'balcon', 'barco', 'blanco', 'bosque', 'brillo', 'brisa', 'bueno', 'buscar', 'cabina', 'cadena', 'calma', 'camino', 'campo', 'canto', 'caucho', 'centro', 'cerca', 'ciervo', 'ciudad', 'claro', 'clima', 'codigo', 'colina', 'cometa', 'coral', 'corona', 'correr', 'cristal', 'cuadro', 'cuarzo', 'cuenta', 'cumbre', 'curva', 'debajo', 'dentro', 'deseo', 'diario', 'dibujo', 'doble', 'dorado', 'dragon', 'dulce', 'efecto', 'ejemplo', 'enlace', 'entero', 'envio', 'equipo', 'escala', 'esfera', 'espuma', 'estado', 'exacto', 'exito', 'fabula', 'facil', 'fieltro', 'figura', 'filtro', 'firme', 'flecha', 'fluido', 'fogata', 'forma', 'fuente', 'fuerza', 'futuro', 'galaxia', 'ganar', 'garza', 'gemelo', 'global', 'grano', 'grupo', 'hablar', 'halcon', 'helado', 'heroe', 'hierro', 'hondo', 'huella', 'humano', 'imagen', 'iman', 'indice', 'inicio', 'islote', 'jardin', 'joven', 'juego', 'junto', 'justo', 'karma', 'ladera', 'lamina', 'lanza', 'largo', 'latido', 'lector', 'legado', 'lengua', 'lento', 'letra', 'lienzo', 'ligero', 'limite', 'limpio', 'linea', 'liquido', 'llama', 'llave', 'lluvia', 'logro', 'lucero', 'lugar', 'madera', 'magia', 'manto', 'marca', 'margen', 'marino', 'matriz', 'medida', 'mejor', 'melodia', 'mente', 'metodo', 'mirada', 'modelo', 'molino', 'monte', 'motor', 'mundo', 'musica', 'nativo', 'neutro', 'niebla', 'nieve', 'nivel', 'noble', 'noche', 'nombre', 'norte', 'novela', 'nucleo', 'nuevo', 'numero', 'objeto', 'oceano', 'octavo', 'oculto', 'orbita', 'orden', 'origen', 'orilla', 'otoño', 'oxido', 'ozono', 'pagina', 'paisaje', 'paloma', 'parque', 'parte', 'paseo', 'piedra', 'piloto', 'pino', 'pista', 'pixel', 'planta', 'plata', 'plaza', 'pluma', 'poema', 'portal', 'prado', 'precio', 'prisma', 'propio', 'prueba', 'puente', 'puerto', 'pulso', 'punto', 'quimera', 'quinto', 'racimo', 'radio', 'ramal', 'rapido', 'rastro', 'razon', 'realce', 'recibo', 'reflejo', 'region', 'regla', 'relato', 'reloj', 'remoto', 'reparo', 'rescate', 'retrato', 'ribera', 'ritmo', 'roble', 'rocio', 'rodar', 'rumbo', 'sabio', 'salida', 'salto', 'sauce', 'sector', 'seguro', 'selva', 'senda', 'sereno', 'sierra', 'siglo', 'silueta', 'simple', 'sistema', 'sitio', 'sobre', 'solar', 'solido', 'sombra', 'sonido', 'suave', 'suelo', 'sueño', 'tabla', 'taller', 'tarde', 'teclado', 'tejido', 'templo', 'teoria', 'tesoro', 'tiempo', 'tierra', 'timon', 'tinta', 'titulo', 'torre', 'tramo', 'trazo', 'trebol', 'tribu', 'trigo', 'trueno', 'tunel', 'unico', 'unidad', 'unido', 'urbano', 'util', 'valle', 'valor', 'vapor', 'varios', 'vector', 'veloz', 'ventana', 'verano', 'verdad', 'verde', 'viaje', 'vidrio', 'viento', 'vigor', 'violin', 'virtud', 'vision', 'vuelo', 'xilofon', 'yunque', 'zafiro', 'zenit'], 'es'),
  3: sanitizeTierWords(['acustico', 'adelante', 'alquimia', 'altitud', 'ambiente', 'analogia', 'anchura', 'apertura', 'archivo', 'armonia', 'arquero', 'asteroide', 'atletico', 'atributo', 'azulejo', 'balanza', 'bandera', 'barrera', 'bateria', 'bitacora', 'brujula', 'cascada', 'catalogo', 'central', 'ceramica', 'circuito', 'claridad', 'colectivo', 'columna', 'comando', 'compas', 'complejo', 'concepto', 'conectar', 'conjunto', 'consola', 'contacto', 'contexto', 'control', 'corriente', 'cosecha', 'creciente', 'crucero', 'cuantico', 'cubierta', 'cultura', 'curvatura', 'decimal', 'defensa', 'densidad', 'destello', 'destino', 'detalle', 'diagrama', 'diamante', 'digital', 'dinamico', 'directo', 'discurso', 'distante', 'dominio', 'eclipse', 'edicion', 'efectivo', 'elastico', 'elemento', 'elevado', 'emblema', 'emision', 'empatia', 'energia', 'enfoque', 'enigma', 'entorno', 'episodio', 'equinox', 'esencia', 'espacio', 'espectral', 'estacion', 'estelar', 'estudio', 'etiqueta', 'exactitud', 'examen', 'explorar', 'extremo', 'factoria', 'frecuencia', 'frontera', 'fundicion', 'galeria', 'garantia', 'generar', 'genuino', 'geologia', 'glaciar', 'gradual', 'grafito', 'gravedad', 'guitarra', 'hallazgo', 'hechizo', 'hexagono', 'historia', 'horizonte', 'humedad', 'impulso', 'inercia', 'infinito', 'informe', 'ingenio', 'inicial', 'insignia', 'instante', 'integro', 'interno', 'inverso', 'jornada', 'justicia', 'kilometro', 'laberinto', 'lampara', 'latitud', 'lectura', 'leyenda', 'libertad', 'libreria', 'linterna', 'logistica', 'longitud', 'luminoso', 'maquina', 'magnitud', 'maniobra', 'mariposa', 'mecanica', 'medicion', 'memoria', 'mensaje', 'mercurio', 'metalico', 'mineral', 'mirador', 'misterio', 'modular', 'momento', 'monitor', 'monolito', 'montaña', 'mosaico', 'muestra', 'natural', 'nebulosa', 'neutral', 'notable', 'novedad', 'numeral', 'objetivo', 'obscuro', 'observar', 'octagono', 'odisea', 'operador', 'optico', 'orbital', 'organico', 'orquesta', 'oxigeno', 'palabra', 'paradoja', 'paralelo', 'parcela', 'patrones', 'pendulo', 'pequeño', 'perfume', 'periodo', 'permiso', 'persona', 'pionero', 'planeta', 'plastico', 'plegable', 'poligono', 'portatil', 'posicion', 'potencia', 'practica', 'preciso', 'prefacio', 'preludio', 'presente', 'primario', 'primero', 'proceso', 'producto', 'programa', 'proyecto', 'promesa', 'proteger', 'quimico', 'quinteto', 'radiante', 'reactor', 'realidad', 'recoger', 'recuerdo', 'redondo', 'reflejar', 'reforma', 'refugio', 'registro', 'relativo', 'relevante', 'remolino', 'renovar', 'replica', 'reporte', 'reserva', 'resolver', 'respeto', 'restaurar', 'resumen', 'retorno', 'revelar', 'reverso', 'robustez', 'rotacion', 'satelite', 'secuencia', 'segmento', 'selecto', 'semilla', 'sendero', 'sensible', 'servicio', 'simbolo', 'simetria', 'sincero', 'sinergia', 'sintaxis', 'sintesis', 'sociedad', 'solsticio', 'soporte', 'sublimar', 'sucesion', 'superior', 'suspiro', 'tablero', 'tactico', 'talento', 'tangente', 'teorema', 'terreno', 'textura', 'tormenta', 'trabajo', 'trayecto', 'tributo', 'triunfo', 'turbina', 'umbral', 'universo', 'urgente', 'utilidad', 'valiente', 'variable', 'vehiculo', 'ventana', 'verdadero', 'version', 'vertical', 'vibrante', 'victoria', 'visitante', 'vitalidad', 'voltaje', 'voluntad', 'voragine', 'yacimientos', 'zoologia'], 'es'),
  4: sanitizeTierWords(['acelerador', 'algoritmo', 'altimetro', 'arquitectura', 'astronomia', 'atmosfera', 'automatico', 'barometro', 'bibliotecas', 'calibracion', 'cartografia', 'catalizador', 'centrifuga', 'cibernetica', 'cinematica', 'coherencia', 'combustible', 'componente', 'computadora', 'confluencia', 'conjetura', 'constelacion', 'constructor', 'continente', 'coordenada', 'cristalino', 'cronometro', 'cuadrante', 'curiosidad', 'declaracion', 'desarrollo', 'descubrir', 'diagnostico', 'diccionario', 'diferencial', 'dimensiones', 'dinamismo', 'dispositivo', 'ecosistema', 'electricidad', 'electronica', 'elevacion', 'encriptado', 'equilibrio', 'equivalente', 'espectrometro'.slice(0, 12), 'estabilidad', 'estructura', 'evaporacion', 'expedicion', 'experimento', 'explorador', 'frecuencias', 'fundamento', 'generadores', 'geometrico', 'giroscopio', 'gravimetria', 'hemisferio', 'herramienta', 'hidraulico', 'holograma', 'iluminacion', 'impedancia', 'incremento', 'indicadores', 'inferencia', 'ingenieria', 'innovacion', 'instrumento', 'integracion', 'intensidad', 'interactivo', 'interferir', 'intermedio', 'invariante', 'ionosfera', 'iteraciones', 'jurisdiccion', 'kilometraje', 'laboratorio', 'laminacion', 'literatura', 'locomocion', 'logaritmico', 'luminiscencia'.slice(0, 12), 'magnetismo', 'manuscrito', 'maquinaria', 'matematicas', 'mecanismos', 'meteorito', 'microscopio', 'milimetros', 'modulacion', 'monocromo', 'movimiento', 'naturaleza', 'navegacion', 'observatorio', 'operaciones', 'oscilacion', 'parametros', 'patrimonio', 'peninsula', 'perimetral', 'perspectiva', 'planetario', 'plataforma', 'polarizado', 'potencial', 'precisiones', 'procesador', 'proyeccion', 'propulsion', 'prototipos', 'proximidad', 'cuaternario', 'radiaciones', 'reconocer', 'rectangulo', 'referencia', 'refraccion', 'regulacion', 'relampago', 'rendimiento', 'repertorio', 'resistencia', 'resolucion', 'resonancia', 'retroceso', 'revolucion', 'secuencial', 'semiconductor'.slice(0, 12), 'simulacion', 'sincronizar', 'sistematico', 'solidaridad', 'submarino', 'superficie', 'supernova', 'telemetria', 'telescopio', 'temperatura', 'topografia', 'trayectoria', 'transistor', 'transporte', 'turbulencia', 'ultrasonido', 'universidad', 'validacion', 'variaciones', 'velocidad', 'ventilacion', 'vibraciones', 'vocabulario', 'xilofonos', 'yuxtapuesto'], 'es'),
};

function indexTierWords(words: readonly string[], language: string): readonly IndexedWordEntry[] {
  return Object.freeze(
    words.map((word) => {
      const lower = word.toLocaleLowerCase(language);
      const isAscii = /^[\x20-\x7e]+$/.test(lower);
      const units = isAscii ? [...lower] : splitGraphemes(lower, language);
      return {
        word,
        lower,
        firstChar: units[0] ?? '',
        charSet: new Set(units),
      };
    }),
  );
}

function buildLanguagePack(
  language: string,
  label: string,
  rawTiers: Readonly<Record<WordTier, readonly string[]>>,
): LanguageTieredVocabulary {
  const tiers: Readonly<Record<WordTier, readonly string[]>> = {
    1: sanitizeTierWords(rawTiers[1], language),
    2: sanitizeTierWords(rawTiers[2], language),
    3: sanitizeTierWords(rawTiers[3], language),
    4: sanitizeTierWords(rawTiers[4], language),
  };
  return {
    language,
    label,
    normalization: 'NFC',
    license: 'CC0-1.0',
    tiers,
    indexedTiers: {
      1: indexTierWords(tiers[1], language),
      2: indexTierWords(tiers[2], language),
      3: indexTierWords(tiers[3], language),
      4: indexTierWords(tiers[4], language),
    },
  };
}

export const WORD_TIER_PACKS: Record<string, LanguageTieredVocabulary> = {
  en: buildLanguagePack('en', 'English', {
    1: EN_TIER_1_RAW,
    2: EN_TIER_2_RAW,
    3: EN_TIER_3_RAW,
    4: EN_TIER_4_RAW,
  }),
  es: buildLanguagePack('es', 'Español', ES_TIERS),
};

/**
 * Registers or overrides a language's tiered vocabulary after NFC normalization and profanity filtering.
 */
export function registerLanguageWordTiers(
  language: string,
  label: string,
  tiers: Readonly<Record<WordTier, readonly string[]>>,
): LanguageTieredVocabulary {
  const key = language.trim().toLowerCase();
  if (!key) throw new Error('Language code is required');
  const normalized = buildLanguagePack(key, label, tiers);
  WORD_TIER_PACKS[key] = normalized;
  return normalized;
}

export function getLanguageWordTiers(language = 'en'): LanguageTieredVocabulary {
  const clean = language.trim().toLowerCase();
  const base = clean.split('-')[0];
  return WORD_TIER_PACKS[clean] ?? WORD_TIER_PACKS[base] ?? WORD_TIER_PACKS.en;
}

/**
 * Extracts up to `limit` (default 3) weakest lowercase keys from a Learn / Progression skill model.
 */
export function extractTopWeakKeys(
  source:
    | Readonly<Record<string, { accuracy: number; n?: number; occurrences?: number }>>
    | ReadonlyArray<{ char: string; accuracy: number; occurrences?: number }>
    | null
    | undefined,
  limit = 3,
  minSamples = 5,
): string[] {
  if (!source || limit <= 0) return [];
  const entries: Array<{ key: string; accuracy: number; count: number }> = [];
  if (Array.isArray(source)) {
    for (const item of source) {
      const k = item.char.normalize('NFC').trim().toLowerCase();
      const count = item.occurrences ?? 0;
      if (k.length === 1 && count >= minSamples && Number.isFinite(item.accuracy)) {
        entries.push({ key: k, accuracy: item.accuracy, count });
      }
    }
  } else {
    for (const [rawKey, stat] of Object.entries(source as Record<string, { accuracy: number; n?: number; occurrences?: number }>)) {
      const k = rawKey.normalize('NFC').trim().toLowerCase();
      const count = stat.n ?? stat.occurrences ?? 0;
      if (k.length === 1 && count >= minSamples && Number.isFinite(stat.accuracy)) {
        entries.push({ key: k, accuracy: stat.accuracy, count });
      }
    }
  }
  entries.sort((a, b) => a.accuracy - b.accuracy || a.key.localeCompare(b.key));
  return entries.slice(0, limit).map((item) => item.key);
}

function resolveTierFromFloat(rng: RandomSource, tierValue: number): WordTier {
  if (!Number.isFinite(tierValue) || tierValue <= 1) return 1;
  if (tierValue >= 4) return 4;
  const low = Math.floor(tierValue) as WordTier;
  const high = Math.min(4, low + 1) as WordTier;
  if (low === high) return low;
  const frac = tierValue - low;
  return rng.next() < frac ? high : low;
}

function pickFromArray<T>(rng: RandomSource, items: readonly T[]): T {
  if (items.length === 0) throw new Error('Cannot pick from an empty word candidate list');
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(rng.next() * items.length)));
  return items[idx];
}

export function wordContainsAnyKey(word: string, keys: readonly string[], language = 'en'): boolean {
  if (keys.length === 0) return false;
  const lower = word.toLocaleLowerCase(language);
  const isAscii = /^[\x20-\x7e]+$/.test(lower);
  if (isAscii) {
    for (const k of keys) {
      if (k.length === 1 && lower.includes(k)) return true;
    }
    return false;
  }
  const lowerUnits = splitGraphemes(lower, language);
  for (const k of keys) {
    if (lowerUnits.includes(k)) return true;
  }
  return false;
}

function entryContainsAnyKey(entry: IndexedWordEntry, keys: readonly string[]): boolean {
  for (let i = 0; i < keys.length; i++) {
    if (entry.charSet.has(keys[i])) return true;
  }
  return false;
}

/**
 * Adaptive word selector (§9):
 * - Selects from the requested difficulty/pressure tier (supports integer `1..4` or float `1.0..4.0`).
 * - Enforces unique starting letters relative to `activeFirstLetters` when available.
 * - Applies layout-aware neighbor spreading via `areCharsPhysicallyAdjacent` from `src/games/input/layouts.ts`.
 * - In `'casual'` mode with `trainWeakKeys: true` and non-empty `weakKeys`, targets a `25%` (`20-30%` band)
 *   rate of words containing at least one of the player's top 3 weakest keys.
 * - In `'ranked'` or `'daily'` mode (or when `trainWeakKeys` is `false`), weak-key injection is strictly `0%`.
 */
export function pickAdaptiveWord(options: PickAdaptiveWordOptions): string {
  const {
    rng,
    tier,
    language = 'en',
    activeFirstLetters = [],
    requireUniqueFirstLetter = true,
    layoutId = 'qwerty',
    avoidAdjacentFirstLetters = true,
    weakKeys = [],
    trainWeakKeys = true,
    mode = 'casual',
    targetWeakKeyRate = TARGET_WEAK_KEY_RATE,
    recentWords = [],
  } = options;

  const pack = getLanguageWordTiers(language);
  const chosenTier = resolveTierFromFloat(rng, tier);
  const baseCandidates =
    pack.indexedTiers?.[chosenTier] ?? indexTierWords(pack.tiers[chosenTier], pack.language);

  const liveFirst = activeFirstLetters
    .map((ch) => ch.normalize('NFC').trim().toLocaleLowerCase(pack.language))
    .filter(Boolean);
  const recentSet =
    recentWords.length > 0
      ? new Set(recentWords.map((w) => w.normalize('NFC').toLocaleLowerCase(pack.language)))
      : null;
  const normalizedLayout = normalizeLayoutId(layoutId);

  let nonRecent =
    recentSet && recentSet.size > 0
      ? baseCandidates.filter((entry) => !recentSet.has(entry.lower))
      : baseCandidates;
  if (nonRecent.length === 0) nonRecent = baseCandidates;

  let uniquePool = nonRecent;
  if (requireUniqueFirstLetter && liveFirst.length > 0) {
    const unique = nonRecent.filter(
      (entry) => entry.firstChar !== '' && !liveFirst.includes(entry.firstChar),
    );
    if (unique.length > 0) uniquePool = unique;
  }

  let spreadPool = uniquePool;
  if (avoidAdjacentFirstLetters && liveFirst.length > 0) {
    const nonAdjacent = uniquePool.filter(
      (entry) =>
        entry.firstChar !== '' &&
        !liveFirst.some((live) => areCharsPhysicallyAdjacent(entry.firstChar, live, normalizedLayout)),
    );
    if (nonAdjacent.length > 0) spreadPool = nonAdjacent;
  }

  // Ranked and Daily modes strictly disable weak-key injection (0%).
  const topThreeWeakKeys = weakKeys
    .map((k) => k.normalize('NFC').trim().toLocaleLowerCase(pack.language))
    .filter((k) => k.length > 0)
    .slice(0, 3);

  const shouldInjectWeakKeys =
    mode === 'casual' &&
    trainWeakKeys &&
    topThreeWeakKeys.length > 0 &&
    targetWeakKeyRate > 0;

  if (!shouldInjectWeakKeys) {
    return pickFromArray(rng, spreadPool).word;
  }

  const clampedRate = Math.max(0, Math.min(1, targetWeakKeyRate));
  const wantWeakWord = rng.next() < clampedRate;

  if (wantWeakWord) {
    const weakSpread = spreadPool.filter((entry) => entryContainsAnyKey(entry, topThreeWeakKeys));
    if (weakSpread.length > 0) return pickFromArray(rng, weakSpread).word;
    // Fallback to unique-first-letter pool before giving up on weak-key match so §4.3 uniqueness holds.
    const weakUnique = uniquePool.filter((entry) => entryContainsAnyKey(entry, topThreeWeakKeys));
    if (weakUnique.length > 0) return pickFromArray(rng, weakUnique).word;
    return pickFromArray(rng, spreadPool).word;
  }

  const nonWeakSpread = spreadPool.filter((entry) => !entryContainsAnyKey(entry, topThreeWeakKeys));
  if (nonWeakSpread.length > 0) return pickFromArray(rng, nonWeakSpread).word;
  return pickFromArray(rng, spreadPool).word;
}
