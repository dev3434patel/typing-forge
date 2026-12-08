export type GameLayoutId =
  | 'qwerty'
  | 'qwerty-uk'
  | 'qwertz'
  | 'azerty'
  | 'dvorak'
  | 'colemak'
  | 'colemak-dh'
  | 'workman';

export interface GameLayoutSpec {
  id: GameLayoutId;
  label: string;
  iso: boolean;
  /** Physical KeyboardEvent.code -> unshifted character on this layout. */
  codeToChar: Readonly<Record<string, string>>;
  /** Lowercase character -> physical KeyboardEvent.code on this layout. */
  charToCode: Readonly<Record<string, string>>;
}

/**
 * Physical staggered row coordinates (in key-unit centers) for standard ANSI/ISO
 * alphanumeric blocks, used to compute physical key adjacency (§4.3 & §4.6).
 */
const PHYSICAL_COORDS: Readonly<Record<string, { x: number; y: number }>> = {
  // Number row (y = 0)
  Backquote: { x: 0, y: 0 },
  Digit1: { x: 1, y: 0 },
  Digit2: { x: 2, y: 0 },
  Digit3: { x: 3, y: 0 },
  Digit4: { x: 4, y: 0 },
  Digit5: { x: 5, y: 0 },
  Digit6: { x: 6, y: 0 },
  Digit7: { x: 7, y: 0 },
  Digit8: { x: 8, y: 0 },
  Digit9: { x: 9, y: 0 },
  Digit0: { x: 10, y: 0 },
  Minus: { x: 11, y: 0 },
  Equal: { x: 12, y: 0 },
  // Top alpha row (y = 1, stagger +0.5u)
  KeyQ: { x: 1.5, y: 1 },
  KeyW: { x: 2.5, y: 1 },
  KeyE: { x: 3.5, y: 1 },
  KeyR: { x: 4.5, y: 1 },
  KeyT: { x: 5.5, y: 1 },
  KeyY: { x: 6.5, y: 1 },
  KeyU: { x: 7.5, y: 1 },
  KeyI: { x: 8.5, y: 1 },
  KeyO: { x: 9.5, y: 1 },
  KeyP: { x: 10.5, y: 1 },
  BracketLeft: { x: 11.5, y: 1 },
  BracketRight: { x: 12.5, y: 1 },
  Backslash: { x: 13.5, y: 1 },
  // Home row (y = 2, stagger +0.75u)
  KeyA: { x: 1.75, y: 2 },
  KeyS: { x: 2.75, y: 2 },
  KeyD: { x: 3.75, y: 2 },
  KeyF: { x: 4.75, y: 2 },
  KeyG: { x: 5.75, y: 2 },
  KeyH: { x: 6.75, y: 2 },
  KeyJ: { x: 7.75, y: 2 },
  KeyK: { x: 8.75, y: 2 },
  KeyL: { x: 9.75, y: 2 },
  Semicolon: { x: 10.75, y: 2 },
  Quote: { x: 11.75, y: 2 },
  IntlHash: { x: 12.75, y: 2 },
  // Bottom row (y = 3, stagger +1.25u; IntlBackslash at 1.25u for ISO)
  IntlBackslash: { x: 1.25, y: 3 },
  KeyZ: { x: 2.25, y: 3 },
  KeyX: { x: 3.25, y: 3 },
  KeyC: { x: 4.25, y: 3 },
  KeyV: { x: 5.25, y: 3 },
  KeyB: { x: 6.25, y: 3 },
  KeyN: { x: 7.25, y: 3 },
  KeyM: { x: 8.25, y: 3 },
  Comma: { x: 9.25, y: 3 },
  Period: { x: 10.25, y: 3 },
  Slash: { x: 11.25, y: 3 },
};

const ALPHA_ROW_CODES = [
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'],
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'],
] as const;

function buildLayout(
  id: GameLayoutId,
  label: string,
  rows: readonly [string, string, string],
  extra: Readonly<Record<string, string>> = {},
  iso = false,
): GameLayoutSpec {
  const codeToChar: Record<string, string> = {
    Digit1: '1', Digit2: '2', Digit3: '3', Digit4: '4', Digit5: '5',
    Digit6: '6', Digit7: '7', Digit8: '8', Digit9: '9', Digit0: '0',
    ...extra,
  };
  rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const code = ALPHA_ROW_CODES[r]?.[c];
      if (code) codeToChar[code] = ch;
    });
  });
  const charToCode: Record<string, string> = {};
  for (const [code, ch] of Object.entries(codeToChar)) {
    const lower = ch.toLowerCase();
    if (!(lower in charToCode)) charToCode[lower] = code;
  }
  return { id, label, iso, codeToChar, charToCode };
}

export const GAME_LAYOUTS: Readonly<Record<GameLayoutId, GameLayoutSpec>> = {
  qwerty: buildLayout(
    'qwerty',
    'QWERTY (US)',
    ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./'],
    { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Quote: "'" },
    false,
  ),
  'qwerty-uk': buildLayout(
    'qwerty-uk',
    'QWERTY (UK)',
    ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./'],
    { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Quote: "'", IntlHash: '#', IntlBackslash: '\\' },
    true,
  ),
  qwertz: buildLayout(
    'qwertz',
    'QWERTZ',
    ['qwertzuiop', 'asdfghjklö', 'yxcvbnm,.-'],
    { Minus: 'ß', BracketLeft: 'ü', Quote: 'ä', IntlHash: '#', IntlBackslash: '<' },
    true,
  ),
  azerty: buildLayout(
    'azerty',
    'AZERTY',
    ['azertyuiop', 'qsdfghjklm', 'wxcvbn,;:!'],
    { Backquote: '²', BracketLeft: '^', BracketRight: '$', Quote: 'ù', IntlHash: '*', IntlBackslash: '<' },
    true,
  ),
  dvorak: buildLayout(
    'dvorak',
    'Dvorak',
    ["',.pyfgcrl", 'aoeuidhtns', ';qjkxbmwvz'],
    { Minus: '[', Equal: ']', BracketLeft: '/', BracketRight: '=', Quote: '-' },
    false,
  ),
  colemak: buildLayout(
    'colemak',
    'Colemak',
    ['qwfpgjluy;', 'arstdhneio', 'zxcvbkm,./'],
    { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Quote: "'" },
    false,
  ),
  'colemak-dh': buildLayout(
    'colemak-dh',
    'Colemak-DH',
    ['qwfpbjluy;', 'arstgmneio', 'zxcdvkh,./'],
    { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Quote: "'" },
    false,
  ),
  workman: buildLayout(
    'workman',
    'Workman',
    ['qdrwbjfup;', 'ashtgyneoi', 'zxmcvkl,./'],
    { Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Quote: "'" },
    false,
  ),
};

export const GAME_LAYOUT_IDS = Object.keys(GAME_LAYOUTS) as readonly GameLayoutId[];

export function normalizeLayoutId(raw: string | undefined | null): GameLayoutId {
  if (!raw) return 'qwerty';
  const clean = raw.trim().toLowerCase();
  if (clean in GAME_LAYOUTS) return clean as GameLayoutId;
  if (clean === 'en-gb' || clean === 'uk') return 'qwerty-uk';
  return 'qwerty';
}

/**
 * Two physical keys are neighbors if their key-cap centers are within 1.55u
 * (covers left/right on the same row and staggered diagonal neighbors above/below).
 */
export function areCodesPhysicallyAdjacent(codeA: string | null | undefined, codeB: string | null | undefined): boolean {
  if (!codeA || !codeB) return false;
  if (codeA === codeB) return true;
  const a = PHYSICAL_COORDS[codeA];
  const b = PHYSICAL_COORDS[codeB];
  if (!a || !b) return false;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.abs(dy) <= 1 && dx * dx + dy * dy <= 1.55 * 1.55;
}

export function areCharsPhysicallyAdjacent(
  charA: string,
  charB: string,
  layoutId: string | undefined = 'qwerty',
): boolean {
  const a = charA.toLowerCase();
  const b = charB.toLowerCase();
  if (a === b) return true;
  const spec = GAME_LAYOUTS[normalizeLayoutId(layoutId)];
  const codeA = spec.charToCode[a];
  const codeB = spec.charToCode[b];
  return areCodesPhysicallyAdjacent(codeA, codeB);
}

interface KeyboardLayoutMapLike {
  get(code: string): string | undefined;
}

interface NavigatorKeyboardLike {
  keyboard?: {
    getLayoutMap?: () => Promise<KeyboardLayoutMapLike>;
  };
}

/**
 * Infer a shipped GameLayoutId from a W3C KeyboardLayoutMap sample.
 */
export function inferLayoutFromMap(map: KeyboardLayoutMapLike): GameLayoutId {
  const q = map.get('KeyQ')?.toLowerCase();
  const w = map.get('KeyW')?.toLowerCase();
  const e = map.get('KeyE')?.toLowerCase();
  const r = map.get('KeyR')?.toLowerCase();
  const t = map.get('KeyT')?.toLowerCase();
  const y = map.get('KeyY')?.toLowerCase();
  const a = map.get('KeyA')?.toLowerCase();
  const s = map.get('KeyS')?.toLowerCase();
  const d = map.get('KeyD')?.toLowerCase();
  const g = map.get('KeyG')?.toLowerCase();
  const z = map.get('KeyZ')?.toLowerCase();

  if (q === 'a' && w === 'z' && a === 'q') return 'azerty';
  if (q === "'" && w === ',' && e === '.') return 'dvorak';
  if (q === 'q' && w === 'd' && e === 'r' && r === 'w') return 'workman';
  if (q === 'q' && w === 'w' && e === 'f' && r === 'p') {
    if (t === 'b' || g === 'g' && d === 's') return t === 'b' ? 'colemak-dh' : 'colemak';
    return 'colemak';
  }
  if (y === 'z' && z === 'y') return 'qwertz';
  if (map.get('IntlHash') === '#' || map.get('IntlBackslash') === '\\') return 'qwerty-uk';
  if (s === 's') return 'qwerty';
  return 'qwerty';
}

export async function detectKeyboardLayout(nav: NavigatorKeyboardLike | undefined = typeof navigator !== 'undefined' ? (navigator as unknown as NavigatorKeyboardLike) : undefined): Promise<GameLayoutId | null> {
  try {
    if (!nav?.keyboard?.getLayoutMap) return null;
    const map = await nav.keyboard.getLayoutMap();
    return inferLayoutFromMap(map);
  } catch {
    return null;
  }
}
