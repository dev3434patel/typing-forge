import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePracticePack, PracticePackError, PRACTICE_PACK_LIMITS, serializePracticePack, validatePracticePack } from '../practice-pack';

const pack = (changes: object = {}) => ({
  format: 'sparowtype-practice-pack', version: 1, title: 'Week 1', language: 'en',
  passages: [{ id: 'one', title: 'One', text: 'calm hands' }], ...changes,
});
describe('practice packs', () => {
  it('survives a round trip and drops unknown fields', () => {
    const parsed = parsePracticePack(JSON.stringify(pack({ studentEmail: 'x', license: 'CC0-1.0' })));
    expect(parsed).not.toHaveProperty('studentEmail');
    expect(parsePracticePack(serializePracticePack(parsed))).toEqual(parsed);
  });
  it('cleans text without losing line breaks, and keeps markup as plain text', () => {
    const [passage] = validatePracticePack(pack({ passages: [{ id: 'a', title: 'A', text: ' <b>x</b>\r\n\tok\u0007 ' }] })).passages;
    expect(passage.text).toBe('<b>x</b>\n\tok');
  });
  it('accepts a byte order mark and normalizes language tags', () => {
    expect(parsePracticePack(`\uFEFF${JSON.stringify(pack({ language: 'HI-in' }))}`).language).toBe('hi-IN');
  });
  it.each([
    ['not json', 'not valid JSON'],
    ['[]', 'not a practice pack'],
    [JSON.stringify(pack({ format: 'other' })), 'must be'],
    [JSON.stringify(pack({ version: 2 })), 'version 2'],
    [JSON.stringify(pack({ language: 'not a tag' })), 'not a language tag'],
    [JSON.stringify(pack({ title: ' ' })), 'title is missing'],
    [JSON.stringify(pack({ passages: [] })), 'no passages'],
    [JSON.stringify(pack({ passages: [null] })), 'Passage 1'],
    [JSON.stringify(pack({ passages: [{ id: 'a', title: 'A', text: '\n' }] })), 'Passage 1 has no text'],
    [JSON.stringify(pack({ passages: [{ id: 'a', title: 'A', text: 'x' }, { id: 'a', title: 'B', text: 'y' }] })), 'repeats the id'],
    [JSON.stringify(pack({ passages: [{ id: 'a', title: 'A', text: 'x'.repeat(PRACTICE_PACK_LIMITS.passageCharacters + 1) }] })), 'longer than'],
    [' '.repeat(PRACTICE_PACK_LIMITS.fileBytes + 1), 'larger than 1 MB'],
  ])('explains what is wrong (%#)', (json, message) => {
    expect(() => parsePracticePack(json)).toThrow(PracticePackError);
    expect(() => parsePracticePack(json)).toThrow(message);
  });
  it.each([['x', 100], ['क', 34]])('refuses to save a pack of "%s" that could not be opened again', (character, count) => {
    const passages = Array.from({ length: count }, (_, index) => ({ id: `p${index}`, title: 'A', text: character.repeat(PRACTICE_PACK_LIMITS.passageCharacters) }));
    const large = validatePracticePack(pack({ passages }));
    expect(() => serializePracticePack(large)).toThrow('larger than 1 MB');
    expect(() => parsePracticePack(JSON.stringify(large))).toThrow('larger than 1 MB');
  });
  const folder = new URL('../../../examples/practice-packs/', import.meta.url);
  it.each(readdirSync(folder).filter(name => name.endsWith('.json')))('the example %s is valid', name => {
    const parsed = parsePracticePack(readFileSync(new URL(name, folder), 'utf8'));
    expect(parsed.license).toBe('CC0-1.0');
    for (const { text } of parsed.passages) expect(text).toBe(text.normalize('NFC'));
  });
});
