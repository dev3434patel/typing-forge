import type { KeyStat } from '@/domain/indic/analysis';

/**
 * A US physical keyboard drawn with the chosen Hindi layout's characters. Used for the printable chart,
 * the next-key guide in lessons (with the finger to use) and the error heatmap on the result screen.
 */
export const KEY_ROWS: readonly (readonly string[])[] = [
  ['Backquote', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'],
  ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'],
  ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'],
  ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash'],
];
export const ROW_OFFSET = ['0', '0.75', '1.05', '1.55'];
export const ROW_LEAD = ['', 'Tab', 'Caps', 'Shift'];

const LATIN: Record<string, string> = {
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'",
  Comma: ',', Period: '.', Slash: '/',
};
export function latinLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return LATIN[code] ?? code;
}

export type Finger = 'lp' | 'lr' | 'lm' | 'li' | 'ri' | 'rm' | 'rr' | 'rp' | 'thumb';
const FINGER_COLUMNS: Finger[][] = [
  ['lp', 'lp', 'lr', 'lm', 'li', 'li', 'ri', 'ri', 'rm', 'rr', 'rp', 'rp', 'rp'],
  ['lp', 'lr', 'lm', 'li', 'li', 'ri', 'ri', 'rm', 'rr', 'rp', 'rp', 'rp', 'rp'],
  ['lp', 'lr', 'lm', 'li', 'li', 'ri', 'ri', 'rm', 'rr', 'rp', 'rp'],
  ['lp', 'lr', 'lm', 'li', 'li', 'ri', 'ri', 'rm', 'rr', 'rp'],
];
export function fingerFor(code: string): Finger {
  if (code === 'Space') return 'thumb';
  for (let row = 0; row < KEY_ROWS.length; row += 1) {
    const column = KEY_ROWS[row].indexOf(code);
    if (column >= 0) return FINGER_COLUMNS[row][column];
  }
  return 'thumb';
}
export const FINGER_NAME: Record<Finger, { en: string; hi: string }> = {
  lp: { en: 'left little finger', hi: 'बाएँ हाथ की छोटी उँगली' },
  lr: { en: 'left ring finger', hi: 'बाएँ हाथ की अनामिका' },
  lm: { en: 'left middle finger', hi: 'बाएँ हाथ की मध्यमा' },
  li: { en: 'left index finger', hi: 'बाएँ हाथ की तर्जनी' },
  ri: { en: 'right index finger', hi: 'दाएँ हाथ की तर्जनी' },
  rm: { en: 'right middle finger', hi: 'दाएँ हाथ की मध्यमा' },
  rr: { en: 'right ring finger', hi: 'दाएँ हाथ की अनामिका' },
  rp: { en: 'right little finger', hi: 'दाएँ हाथ की छोटी उँगली' },
  thumb: { en: 'thumb', hi: 'अँगूठा' },
};

export function heatLevel(stat: KeyStat | undefined): number {
  if (!stat || !stat.errors) return 0;
  const rate = stat.errors / Math.max(stat.needed, 1);
  return rate >= 0.3 ? 3 : rate >= 0.12 ? 2 : 1;
}

/** "Shift+KeyF" -> "Shift + F"; "Alt+0216" -> "Alt 0216". */
export function keyLabel(spec: string): string {
  if (spec.startsWith('Alt+')) return `Alt ${spec.slice(4)}`;
  return spec
    .split('+')
    .map((part) => (part === 'Shift' || part === 'AltGr' ? part : part === 'Space' ? 'Space' : latinLabel(part)))
    .join(' + ');
}
