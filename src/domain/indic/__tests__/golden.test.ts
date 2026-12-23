import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { committedText, parseSpec, replay } from '../engine';
import { getLayout } from '../layouts';

/**
 * Golden corpus: tests/golden/<layout>.json, at least 1,000 cases per layout (see golden-generate.test.ts
 * for where each expected value comes from). CI fails if any case fails.
 */
const LAYOUTS = ['remington-gail', 'remington-cbi', 'inscript-hindi', 'krutidev', 'devlys'];
interface GoldenFile {
  layout: string;
  cases: { id: string; category: string; keys: string[]; expected: string }[];
}

for (const id of LAYOUTS) {
  const file: GoldenFile = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../tests/golden', `${id}.json`), 'utf8'));
  describe(`golden corpus: ${id}`, () => {
    it('has at least 1,000 cases covering every category', () => {
      expect(file.layout).toBe(id);
      expect(file.cases.length).toBeGreaterThanOrEqual(1000);
      const categories = new Set(file.cases.map((golden) => golden.category));
      for (const needed of ['key', 'matra', 'nukta', 'conjunct', 'reph', 'short-i-cluster', 'punctuation-numerals', 'alt-code', 'backspace'])
        expect(categories, needed).toContain(needed);
    });
    it('every case types exactly its expected text', () => {
      const layout = getLayout(id);
      const failures = file.cases
        .map((golden) => ({ golden, got: committedText(replay(layout, golden.keys.map(parseSpec))).normalize('NFC') }))
        .filter(({ golden, got }) => got !== golden.expected.normalize('NFC'))
        .map(({ golden, got }) => `${golden.id} [${golden.category}] ${golden.keys.join(' ')} expected ${golden.expected} got ${got}`);
      expect(failures).toEqual([]);
    });
  });
}
