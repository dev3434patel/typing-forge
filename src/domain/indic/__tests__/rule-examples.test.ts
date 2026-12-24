import { describe, expect, it } from 'vitest';
import { alignWords, RULE_SET_FILES, ruleSetFromJson, tokenize } from '../scoring';

/** Every example written in a rule set's source document (rules/<id>.json "examples") is a test. */
for (const file of RULE_SET_FILES) {
  describe(`rule set ${file.id}: source examples`, () => {
    const rules = ruleSetFromJson(file);
    it('names its source and the date it was checked', () => {
      expect(file.source.length).toBeGreaterThan(10);
      expect(file.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    });
    for (const example of file.examples ?? []) {
      it(example.name, () => {
        const { diffs } = alignWords(tokenize(example.passage), tokenize(example.typed), rules);
        expect(diffs.filter((diff) => diff.kind !== 'match').map((diff) => [diff.kind, diff.weight])).toEqual(example.expect);
      });
    }
  });
}
