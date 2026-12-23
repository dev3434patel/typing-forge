/**
 * Kruti Dev 010 <-> Unicode encoding layer used by the Kruti Dev and DevLys typing modes (the typed text is
 * stored in the font's encoding and shown in Unicode). This is an engine part, not a converter tool.
 */
export {
  convert,
  countText,
  detectEncoding,
  inspectUnicodeInput,
  krutiToUnicode,
  unicodeToKruti,
  type DetectedEncoding,
  type Direction,
  type TextCounts,
  type UnicodeInputReport,
} from './convert';
