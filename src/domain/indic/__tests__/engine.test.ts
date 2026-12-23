import { describe, expect, it } from 'vitest';
import { backspace, committedText, displayText, emptyState, parseSpec, press, replay } from '../engine';
import { getLayout } from '../layouts';
import { US_QWERTY_KEYS } from '../layouts/remington-gail';
import type { KeyStroke } from '../types';

const gail = getLayout('remington-gail');
const inscript = getLayout('inscript-hindi');
const gujarati = getLayout('inscript-gujarati');

/** Types a string of US-keyboard characters as physical key presses. */
function typewriter(keys: string): KeyStroke[] {
  return [...keys].map((char) => {
    const spec = US_QWERTY_KEYS[char];
    if (!spec) throw new Error(`No key for ${char}`);
    return parseSpec(spec);
  });
}

const specs = (...list: string[]): KeyStroke[] => list.map(parseSpec);

describe('InScript Hindi', () => {
  const cases: [string[], string][] = [
    [['KeyK', 'KeyF'], 'कि'],
    [['KeyV', 'KeyC', 'KeyM', 'KeyD', 'KeyL', 'KeyS'], 'नमस्ते'],
    [['Shift+KeyY', 'KeyE', 'KeyJ', 'KeyL'], 'भारत'],
    [['Shift+Digit7', 'KeyC', 'KeyE'], 'क्षमा'],
    [['Shift+KeyD'], 'अ'],
    [['Shift+KeyE'], 'आ'],
    [['KeyK', 'KeyX'], 'कं'],
    [['Shift+Period'], '।'],
    [['KeyK', 'KeyD', 'Quote'], 'क्ट'],
    [['KeyO', 'KeyF', 'KeyV'], 'दिन'],
    [['KeyK', 'KeyR'], 'की'],
    [['KeyJ', 'KeyT'], 'रू'],
    [['Shift+Digit8'], 'श्र'],
    [['Shift+Digit5'], 'ज्ञ'],
  ];
  for (const [keys, expected] of cases) {
    it(`${keys.join(' ')} → ${expected}`, () => {
      expect(committedText(replay(inscript, specs(...keys)))).toBe(expected);
    });
  }

  it('ignores keys the layout does not use', () => {
    const result = press(inscript, emptyState(), { code: 'F5' });
    expect(result.accepted).toBe(false);
    expect(result.state.keyDepressions).toBe(0);
  });

  it('counts key depressions, backspace included', () => {
    const state = backspace(replay(inscript, specs('KeyK', 'KeyF')));
    expect(state.keyDepressions).toBe(3);
    expect(committedText(state)).toBe('क');
  });
});

describe('Remington GAIL typewriter order', () => {
  const cases: [string, string][] = [
    ['fd', 'कि'],
    ['fdrkc', 'किताब'],
    ['fnu', 'दिन'],
    ['ue', 'नम'],
    ['ueLrs', 'नमस्ते'],
    ['Hkkjr', 'भारत'],
    ['dk;Z', 'कार्य'],
    ['deZ', 'कर्म'],
    ['/keZ', 'धर्म'],
    ['fiz', 'प्रि'],
    ['fL(', 'स्त्रि'],
    ['Dk', 'क'],
    ['fDk', 'कि'],
    ['vk', 'आ'],
    ['vks', 'ओ'],
    ['vkS', 'औ'],
    ['bZ', 'ई'],
    ['mq', 'ऊ'],
    ['K', 'ज्ञ'],
    ['J', 'श्र'],
    ['(', 'त्र'],
    ['!', '।'],
    ['!!', '॥'],
    ['1#', '1:'],
    ['d#', 'कः'],
    ['dks', 'को'],
    ['dkS', 'कौ'],
    ['d]', 'क,'],
    ['gS', 'है'],
    ['esa', 'में'],
  ];
  for (const [keys, expected] of cases) {
    it(`${keys} → ${expected}`, () => {
      expect(committedText(replay(gail, typewriter(keys))).normalize('NFC')).toBe(expected.normalize('NFC'));
    });
  }

  it('adds a nukta with the backquote key', () => {
    expect(committedText(replay(gail, typewriter('M`'))).normalize('NFC')).toBe('ड़'.normalize('NFC'));
  });

  it('shows a waiting short-i before its consonant while typing', () => {
    const waiting = replay(gail, typewriter('fD'));
    expect(waiting.pendingShortI).toBe(true);
    expect(displayText(waiting)).toBe('िक्');
    // An unfinished half letter: the short-i stays where it was typed, never after a halant.
    expect(committedText(waiting)).toBe('िक्');
  });

  it('backspace removes a waiting short-i', () => {
    const state = backspace(replay(gail, typewriter('f')));
    expect(state.pendingShortI).toBe(false);
    expect(committedText(state)).toBe('');
  });

  it('keeps a short-i where it was typed when no consonant follows', () => {
    expect(committedText(replay(gail, typewriter('f ')))).toBe('ि ');
  });

  it('types a space and digits', () => {
    expect(committedText(replay(gail, typewriter('d 12')))).toBe('क 12');
  });

  it('Kruti Dev mode uses the same keystrokes', () => {
    expect(committedText(replay(getLayout('krutidev'), typewriter('fdrkc')))).toBe('किताब');
  });
});

describe('InScript Gujarati', () => {
  it('types ગુજરાત', () => {
    expect(committedText(replay(gujarati, specs('KeyI', 'KeyG', 'KeyP', 'KeyJ', 'KeyE', 'KeyL')))).toBe('ગુજરાત');
  });
  it('types કિ in logical order', () => {
    expect(committedText(replay(gujarati, specs('KeyK', 'KeyF')))).toBe('કિ');
  });
});

describe('Remington GAIL short-i edge cases (review fixes)', () => {
  it('a halant after the placed short-i reopens the conjunct: ि द ् ध → द्धि', () => {
    const state = replay(gail, [...typewriter('fn+'), parseSpec('AltGr+KeyD')]);
    expect(committedText(state)).toBe('द्धि');
    expect(displayText(state)).toBe('द्धि');
  });

  it('a space while a half letter waits keeps the short-i in its own word', () => {
    const state = replay(gail, typewriter('fD r'));
    expect(committedText(state)).toBe('िक् त');
  });

  it('backspacing the halant of a waiting half letter places the short-i after the full letter', () => {
    const state = replay(gail, [...typewriter('fD'), { code: 'Backspace', shift: false, altGraph: false }, ...typewriter('r')]);
    expect(committedText(state)).toBe('कित');
  });

  it('never puts a short-i straight after a halant in committed text', () => {
    const state = replay(gail, typewriter('fD'));
    expect(committedText(state)).not.toContain('\u094D\u093F');
  });

  it('a second rakar does not slot in before the short-i again', () => {
    expect(committedText(replay(gail, typewriter('fdz')))).toBe('क्रि');
    expect(committedText(replay(gail, typewriter('fdzz')))).not.toContain('क्र्रि');
  });
});

describe('backspace back onto a placed short-i', () => {
  it('a rakar after deleting a stray space still slots in before the short-i', () => {
    const strokes = [...typewriter('fd '), { code: 'Backspace', shift: false, altGraph: false }, ...typewriter('z')];
    expect(committedText(replay(gail, strokes))).toBe('क्रि');
  });
});
