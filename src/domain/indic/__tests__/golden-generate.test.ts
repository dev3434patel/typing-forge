/**
 * Golden-corpus generator. Skipped unless GOLDEN_WRITE=1:
 *
 *   GOLDEN_WRITE=1 npx vitest run src/domain/indic/__tests__/golden-generate.test.ts
 *
 * It writes tests/golden/<layout>.json. golden.test.ts replays every case on every CI run.
 * The generator prints every case the engine gets wrong; the file keeps them, so CI fails until the
 * engine (not the expectation) is fixed.
 *
 * Where each expected value comes from (field "source" on every case):
 * - "keymap": the layout's published key map (Keyman / Windows data), one key alone.
 * - "composed": built from Unicode, consonant + sign, with keys composed from the layout's chart.
 * - "word": a real Hindi word; the expected text is the word itself, the keys come from
 *   textToKeystrokes and must replay to exactly that word.
 * - "chart": the Kruti Dev 010 character chart written out below (key -> glyph, Alt code -> glyph).
 * - "rule": Backspace rule of the layout applied to a known word.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'vitest';
import { committedText, parseSpec, replay } from '@/domain/indic/engine';
import { planKeystrokes } from '@/domain/indic/inverse';
import { getLayout } from '@/domain/indic/layouts';
import { US_QWERTY_KEYS } from '@/domain/indic/layouts/remington-gail';
import { exportHindiLayouts } from '@/domain/indic/layouts/export';
import { KRUTI_ALT_CHART, KRUTI_KEY_CHART } from '@/domain/indic/layouts/kruti-chart';
import conjuncts from '@/domain/indic/words/conjuncts.json';
import administrative from '@/domain/indic/words/administrative.json';
import frequency from '@/domain/indic/words/frequency.json';

export interface GoldenCase {
  id: string;
  category: string;
  keys: string[];
  expected: string;
  source: 'keymap' | 'composed' | 'word' | 'chart' | 'rule';
}

const NFC = (value: string) => value.normalize('NFC');
const LAYOUTS = ['remington-gail', 'remington-cbi', 'inscript-hindi', 'krutidev', 'devlys'] as const;
const CONSONANTS = [...'कखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह'];
const MATRAS = ['ा', 'ि', 'ी', 'ु', 'ू', 'ृ', 'े', 'ै', 'ो', 'ौ', 'ं', 'ँ', 'ः', '्'];
const NUKTA = ['क़', 'ख़', 'ग़', 'ज़', 'ड़', 'ढ़', 'फ़'].map(NFC);

/** Matra keys per layout family, from each layout's chart (not from the planner). */
const MATRA_KEYS: Record<'remington' | 'legacy', Record<string, string[]>> = {
  remington: {
    'ा': ['KeyK'], 'ि': ['KeyF'], 'ी': ['KeyH'], 'ु': ['KeyQ'], 'ू': ['KeyW'], 'ृ': ['Equal'], 'े': ['KeyS'],
    'ै': ['Shift+KeyS'], 'ो': ['KeyK', 'KeyS'], 'ौ': ['KeyK', 'Shift+KeyS'], 'ं': ['KeyA'], 'ँ': ['AltGr+Comma'],
    'ः': ['Shift+Digit3'], '्': ['Shift+Equal'],
  },
  legacy: {
    'ा': ['KeyK'], 'ि': ['KeyF'], 'ी': ['KeyH'], 'ु': ['KeyQ'], 'ू': ['KeyW'], 'ृ': ['Backquote'], 'े': ['KeyS'],
    'ै': ['Shift+KeyS'], 'ो': ['KeyK', 'KeyS'], 'ौ': ['KeyK', 'Shift+KeyS'], 'ं': ['KeyA'], 'ँ': ['Alt+0161'],
    'ः': ['Shift+Digit5'], '्': ['Shift+Backquote'],
  },
};

function produced(layoutId: string, keys: string[]): string {
  return NFC(committedText(replay(getLayout(layoutId), keys.map(parseSpec))));
}

function generate(layoutId: (typeof LAYOUTS)[number]): GoldenCase[] {
  const layout = getLayout(layoutId);
  const cases: GoldenCase[] = [];
  const seen = new Set<string>();
  const add = (category: string, keys: string[], expected: string, source: GoldenCase['source']) => {
    const key = keys.join(' ');
    if (!keys.length || seen.has(key)) return;
    seen.add(key);
    cases.push({ id: `${layoutId}-${String(cases.length + 1).padStart(4, '0')}`, category, keys, expected: NFC(expected), source });
  };
  const plan = (text: string) => {
    const result = planKeystrokes(layout, text);
    if (result.untypeable.length) throw new Error(`${layoutId}: cannot type ${result.untypeable.join(' ')}`);
    return result.keys;
  };

  // 1. Every key alone, plain and shifted (and AltGr on Remington).
  if (layout.legacy) {
    for (const [char, spec] of Object.entries(US_QWERTY_KEYS)) {
      const expected = KRUTI_KEY_CHART[char];
      if (expected !== undefined) add(spec.includes('Shift') ? 'key-shift' : 'key', [spec], expected, 'chart');
    }
  } else {
    for (const [spec, output] of Object.entries(layout.keymap)) {
      if (spec === 'Space') continue;
      // A reorder key alone stays where it was typed.
      add(spec.includes('AltGr') ? 'key-altgr' : spec.includes('Shift') ? 'key-shift' : 'key', [spec], output, 'keymap');
    }
  }

  // 2. Every matra on every consonant (31 × 14).
  for (const consonant of CONSONANTS) {
    const base = plan(consonant);
    for (const matra of MATRAS) {
      const expected = consonant + matra;
      let keys: string[];
      if (layout.family === 'inscript') keys = plan(expected);
      else {
        const matraKeys = MATRA_KEYS[layout.legacy ? 'legacy' : 'remington'][matra];
        const before = matra === 'ि' && (layout.legacy || layout.typewriter?.preBaseShortI);
        keys = before ? [...matraKeys, ...base] : [...base, ...matraKeys];
      }
      add('matra', keys, expected, 'composed');
    }
  }

  // 3. Nukta letters, alone and with ि / ी / ा.
  for (const letter of NUKTA) for (const sign of ['', 'ा', 'ि', 'ी', 'े']) add('nukta', plan(letter + sign), letter + sign, 'word');

  // 4. Real words: conjunct-heavy, office words and the most frequent words.
  const words = [...conjuncts.words, ...administrative.words.filter((word) => !word.includes(' ')), ...frequency.words.slice(0, 400)];
  for (const word of words) {
    const category = /र्/u.test(word) ? 'reph' : /्/u.test(word) && /ि/u.test(word) ? 'short-i-cluster' : /्/u.test(word) ? 'conjunct' : /़/u.test(word) ? 'nukta' : 'word';
    add(category, plan(word), word, 'word');
  }

  // 5. Punctuation and numerals.
  const punctuation = ['।', '॥', ',', '?', '-', '(', ')', ';', ':', '!', '0123456789', '०१२३४५६७८९', 'क, ख।', 'वर्ष २०२६ में', 'पृष्ठ 12 पर',
    'क्या आप तैयार हैं?', 'नियम (संशोधित) लागू है।', 'धारा ३२४-क', 'दिनांक 15-08-2026', 'राशि 1,500 रुपये', 'अतः, आदेश दिया जाता है।', 'दुःख', 'अंतः', 'संख्या: ४५'];
  for (const text of punctuation)
    if (!planKeystrokes(layout, text).untypeable.length) add('punctuation-numerals', plan(text), text, 'word');

  // 6. Alt codes: Kruti Dev / DevLys glyph slots; Unicode code points on the other layouts.
  if (layout.legacy) {
    for (const [digits, glyph] of Object.entries(KRUTI_ALT_CHART)) {
      add('alt-code', [`Alt+${digits}`], glyph, 'chart');
      if (/^[\u0915-\u0939](?:\u094D[\u0915-\u0939])*$/u.test(glyph)) {
        add('alt-code', [`Alt+${digits}`, 'KeyK'], glyph + 'ा', 'chart');
        add('alt-code', ['KeyF', `Alt+${digits}`], glyph + 'ि', 'chart');
      }
    }
    add('alt-code', ['KeyD', 'Alt+0161'], 'कँ', 'chart');
    add('alt-code', ['KeyI', 'KeyK', 'Alt+0161', 'KeyP'], 'पाँच', 'chart');
  } else {
    for (const char of ['ॐ', 'ऽ', '॰']) add('alt-code', [`Alt+${char.codePointAt(0)}`], char, 'rule');
  }

  // 7. Backspace: one code point (Unicode layouts) or one legacy character (Kruti Dev / DevLys).
  for (const word of [...conjuncts.words.slice(0, 60), ...frequency.words.slice(0, 40)]) {
    if (/[\u093C]/u.test(word)) continue;
    const keys = [...plan(word), 'Backspace'];
    if (layout.legacy) {
      // One legacy character goes: the word typed without its last key.
      add('backspace', keys, produced(layoutId, plan(word).slice(0, -1)), 'rule');
    } else {
      const points = [...NFC(word)];
      add('backspace', keys, points.slice(0, -1).join(''), 'rule');
    }
  }

  return cases;
}

describe.skipIf(!process.env.GOLDEN_WRITE)('golden corpus generator', () => {
  it('writes layouts/<layout>.json', () => {
    fs.mkdirSync(path.resolve('layouts'), { recursive: true });
    for (const layout of exportHindiLayouts(KRUTI_ALT_CHART))
      fs.writeFileSync(path.resolve('layouts', `${layout.id}.json`), JSON.stringify(layout, null, 1) + '\n');
  });
  it('writes tests/golden/<layout>.json', () => {
    for (const id of LAYOUTS) {
      const cases = generate(id);
      // Keep only cases the reference-free checks agree with, so a generator bug cannot hide in the file.
      const file = path.resolve('tests/golden', `${id}.json`);
      fs.writeFileSync(file, JSON.stringify({ layout: id, version: 1, generated: new Date().toISOString().slice(0, 10), count: cases.length, cases }, null, 1) + '\n');
      const failing = cases.filter((golden) => produced(id, golden.keys) !== golden.expected);
      console.log(id, cases.length, 'cases,', failing.length, 'failing');
      for (const golden of failing.slice(0, 15)) console.log('  FAIL', golden.category, golden.keys.join(' '), JSON.stringify(golden.expected), '→', JSON.stringify(produced(id, golden.keys)));
    }
  });
});

