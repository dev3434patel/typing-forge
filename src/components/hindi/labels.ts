import type { ExamPreset, PassMetric } from '@/domain/indic/presets';
import type { MistakeKind } from '@/domain/indic/scoring';
import type { IndicLayout } from '@/domain/indic/types';
import { formatNumber, formatSpeed, type HindiUiLocale } from './i18n';

/** Display text for layouts, presets and mistakes in both interface languages. */
const LAYOUT_USED_FOR_HI: Record<string, string> = {
  'remington-gail': 'टाइपराइटर लेआउट, जो सीपीसीटी, एसएससी, न्यायालय और अधिकांश हिंदी राज्यों की परीक्षाओं में चलता है।',
  'remington-cbi': 'रेमिंगटन जैसी कुंजियाँ, पर छोटी इ की मात्रा (ि) व्यंजन के बाद टाइप होती है।',
  'inscript-hindi': 'भारत सरकार का मानक कीबोर्ड (मंगल यूनिकोड), जो एसएससी और कई केंद्रीय परीक्षाओं में मिलता है।',
  krutidev: 'कृतिदेव फ़ॉन्ट में रेमिंगटन टाइपराइटर कुंजियाँ (यूपीएसएसएससी, राजस्थान, बिहार और न्यायालय परीक्षाएँ)। ऑल्ट कोड चलते हैं।',
  devlys: 'देवलिस फ़ॉन्ट में रेमिंगटन टाइपराइटर कुंजियाँ, कृतिदेव 010 जैसी ही। ऑल्ट कोड चलते हैं।',
};

export function layoutUsedFor(layout: IndicLayout, locale: HindiUiLocale): string {
  return locale === 'hi' ? LAYOUT_USED_FOR_HI[layout.id] ?? layout.usedFor : layout.usedFor;
}

export function layoutName(layout: IndicLayout, locale: HindiUiLocale): string {
  return locale === 'hi' ? layout.nativeName : layout.name;
}

export function presetName(preset: ExamPreset, locale: HindiUiLocale): string {
  return locale === 'hi' && preset.nameHi ? preset.nameHi : preset.name;
}

export function presetSummary(preset: ExamPreset, locale: HindiUiLocale): string {
  return locale === 'hi' && preset.summaryHi ? preset.summaryHi : preset.summary;
}

const UNIT: Record<Exclude<PassMetric, 'none'>, Record<HindiUiLocale, string>> = {
  kdph: { en: 'KDPH', hi: 'KDPH' },
  netWpm: { en: 'net WPM', hi: 'शुद्ध WPM' },
  grossWpm: { en: 'gross WPM', hi: 'सकल WPM' },
  rrb: { en: 'WPM by the railway rule', hi: 'WPM (रेलवे के नियम से)' },
};

/** "9,000 KDPH", "25 net WPM", or "No pass mark". */
export function passMark(preset: ExamPreset, locale: HindiUiLocale): string {
  if (preset.passMetric === 'none') return locale === 'hi' ? 'कोई पास अंक नहीं' : 'No pass mark';
  return `${formatNumber(preset.passThreshold)} ${UNIT[preset.passMetric][locale]}`;
}

export const KIND_LABEL: Record<MistakeKind, Record<HindiUiLocale, string>> = {
  omission: { en: 'Left out', hi: 'छूटा शब्द' },
  substitution: { en: 'Wrong word', hi: 'गलत शब्द' },
  addition: { en: 'Extra word', hi: 'अतिरिक्त शब्द' },
  repetition: { en: 'Repeated', hi: 'दोहराया गया' },
  incomplete: { en: 'Incomplete', hi: 'अधूरा शब्द' },
  spacing: { en: 'Spacing', hi: 'स्पेस की गलती' },
  punctuation: { en: 'Punctuation', hi: 'विराम चिह्न' },
  transposition: { en: 'Swapped order', hi: 'क्रम उलटा' },
};

/** "1 full mistake", "2 half mistakes". */
export function countMistakes(count: number, kind: 'full' | 'half', locale: HindiUiLocale): string {
  if (locale === 'hi') return `${formatNumber(count)} ${kind === 'full' ? 'पूर्ण' : 'आधी'} ${count === 1 ? 'गलती' : 'गलतियाँ'}`;
  return `${formatNumber(count)} ${kind} ${count === 1 ? 'mistake' : 'mistakes'}`;
}

/** Verdict line in the interface language (the domain's reason is English). */
export function verdictReason(preset: ExamPreset, measured: number, errorPercent: number, passed: boolean | null, locale: HindiUiLocale): string {
  if (passed === null || preset.passMetric === 'none') return locale === 'hi' ? 'अभ्यास टेस्ट: कोई पास अंक नहीं।' : 'Practice test: no pass mark.';
  // The railway rule is named once in a sentence, the mark beside it is the bare number.
  const mark = preset.passMetric === 'rrb' ? `${formatNumber(preset.passThreshold)} WPM` : passMark(preset, locale);
  const got = `${preset.passMetric === 'kdph' ? formatNumber(measured) : formatSpeed(measured)} ${UNIT[preset.passMetric][locale]}`;
  if (measured < preset.passThreshold) return locale === 'hi' ? `आपकी गति ${got} रही; आवश्यक ${mark} है।` : `You reached ${got}; the exam needs ${mark}.`;
  if (!passed && preset.maxErrorPercent !== undefined) {
    return locale === 'hi'
      ? `गति पर्याप्त है, पर त्रुटि ${errorPercent}% है (सीमा ${preset.maxErrorPercent}%)।`
      : `Your speed is enough, but errors are ${errorPercent}% (the limit is ${preset.maxErrorPercent}%).`;
  }
  return locale === 'hi' ? `आपकी गति ${got} रही; पास अंक ${mark} है।` : `You reached ${got}; the pass mark is ${mark}.`;
}

export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  return `${String(minutes).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export const PATTERN_SHORT: Record<import('@/domain/indic/analysis').ErrorPattern, Record<HindiUiLocale, string>> = {
  'short-i': { en: 'Short i (ि) order', hi: 'छोटी इ (ि) का क्रम' },
  matra: { en: 'Matras', hi: 'मात्राएँ' },
  halant: { en: 'Half letters', hi: 'आधे अक्षर' },
  nukta: { en: 'Nukta', hi: 'नुक्ता' },
  nasal: { en: 'Anusvara / chandrabindu', hi: 'अनुस्वार / चंद्रबिंदु' },
  reph: { en: 'Reph (र्)', hi: 'रेफ (र्)' },
  letter: { en: 'Other letters', hi: 'अन्य अक्षर' },
};
