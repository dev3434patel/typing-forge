/**
 * Practice packs: small JSON files that teachers and developers can write by hand,
 * share, and open in SparowTyping or in their own app. The format is described in
 * docs/CONTENT_PACKS.md. A pack is data only: nothing in it is run or rendered as HTML.
 */
export const PRACTICE_PACK_FORMAT = 'sparowtype-practice-pack' as const;
export const PRACTICE_PACK_VERSION = 1 as const;
export const PRACTICE_PACK_LIMITS = Object.freeze({ fileBytes: 1_000_000, passages: 200, passageCharacters: 10_000, labelCharacters: 200 });

export interface PracticePassage {
  id: string;
  title: string;
  text: string;
}
export interface PracticePack {
  format: typeof PRACTICE_PACK_FORMAT;
  version: typeof PRACTICE_PACK_VERSION;
  title: string;
  /** BCP 47 language tag, such as "en", "hi" or "gu". */
  language: string;
  author?: string;
  license?: string;
  passages: PracticePassage[];
}

/** Explains what to fix in a pack, in words meant for the person who wrote it. */
export class PracticePackError extends Error {
  override name = 'PracticePackError';
}
const fail = (message: string): never => { throw new PracticePackError(message); };

function label(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim()) return fail(`${name} is missing.`);
  const text = value.normalize('NFC').trim();
  if (text.length > PRACTICE_PACK_LIMITS.labelCharacters) return fail(`${name} is longer than ${PRACTICE_PACK_LIMITS.labelCharacters} characters.`);
  return text;
}
function language(value: unknown): string {
  const tag = label(value, 'The language');
  try { return Intl.getCanonicalLocales(tag)[0]; } catch { return fail(`"${tag}" is not a language tag. Use one such as "en", "hi" or "gu".`); }
}
function passageText(value: unknown, name: string): string {
  if (typeof value !== 'string') return fail(`${name} has no text.`);
  if (value.length > PRACTICE_PACK_LIMITS.passageCharacters) return fail(`${name} is longer than ${PRACTICE_PACK_LIMITS.passageCharacters.toLocaleString('en')} characters.`);
  // Keep tabs and line breaks; drop other control characters that cannot be typed.
  // eslint-disable-next-line no-control-regex
  const text = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').normalize('NFC').trim();
  return text || fail(`${name} has no text.`);
}

/** Check a pack and return a clean copy. Unknown fields are dropped. Throws PracticePackError. */
export function validatePracticePack(value: unknown): PracticePack {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail('This is not a practice pack.');
  const source = value as Record<string, unknown>;
  if (source.format !== PRACTICE_PACK_FORMAT) return fail(`This is not a practice pack. "format" must be "${PRACTICE_PACK_FORMAT}".`);
  if (source.version !== PRACTICE_PACK_VERSION) return fail(`This pack uses version ${String(source.version)}. Only version ${PRACTICE_PACK_VERSION} is supported.`);
  if (!Array.isArray(source.passages) || !source.passages.length) return fail('The pack has no passages.');
  if (source.passages.length > PRACTICE_PACK_LIMITS.passages) return fail(`The pack has more than ${PRACTICE_PACK_LIMITS.passages} passages.`);
  const seen = new Set<string>();
  const passages = source.passages.map((entry: unknown, index): PracticePassage => {
    const name = `Passage ${index + 1}`;
    if (!entry || typeof entry !== 'object') return fail(`${name} is not an object.`);
    const item = entry as Record<string, unknown>;
    const id = label(item.id, `${name}: the id`);
    if (seen.has(id)) return fail(`${name} repeats the id "${id}".`);
    seen.add(id);
    return { id, title: label(item.title, `${name}: the title`), text: passageText(item.text, name) };
  });
  return {
    format: PRACTICE_PACK_FORMAT,
    version: PRACTICE_PACK_VERSION,
    title: label(source.title, 'The pack title'),
    language: language(source.language),
    ...(source.author === undefined ? {} : { author: label(source.author, 'The author') }),
    ...(source.license === undefined ? {} : { license: label(source.license, 'The license') }),
    passages,
  };
}
const tooLarge = (json: string) => new TextEncoder().encode(json).length > PRACTICE_PACK_LIMITS.fileBytes;
export function parsePracticePack(json: string): PracticePack {
  if (tooLarge(json)) return fail('The file is larger than 1 MB.');
  let value: unknown;
  try { value = JSON.parse(json.replace(/^\uFEFF/, '')); } catch { return fail('The file is not valid JSON.'); }
  return validatePracticePack(value);
}
/** Readable, stable JSON that parsePracticePack accepts. */
export function serializePracticePack(pack: PracticePack): string {
  const json = `${JSON.stringify(validatePracticePack(pack), null, 2)}\n`;
  return tooLarge(json) ? fail('The pack is larger than 1 MB. Split it into smaller packs.') : json;
}
