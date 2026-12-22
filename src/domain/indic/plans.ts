/**
 * Free and Pro features of the Hindi test. Pro is an entitlement granted by an admin (backend table
 * hindi_entitlements); there is no payment code. Everything an exam candidate needs to practise and
 * be judged fairly stays free: every exam pattern, every layout, the word-by-word check, lessons and
 * certificates. Pro adds convenience and depth. Change a feature's tier here only.
 */
export type HindiFeature = 'custom-test' | 'own-passage' | 'review-deck' | 'weak-key-drill' | 'full-history' | 'history-export';

export interface FeatureInfo {
  tier: 'free' | 'pro';
  en: string;
  hi: string;
}

export const HINDI_FEATURES: Readonly<Record<HindiFeature, FeatureInfo>> = {
  'custom-test': { tier: 'pro', en: 'Custom test length', hi: 'मनचाही टेस्ट अवधि' },
  'own-passage': { tier: 'pro', en: 'Type your own passage', hi: 'अपना अनुच्छेद टाइप करें' },
  'review-deck': { tier: 'pro', en: 'Spaced review of missed words', hi: 'छूटे शब्दों का तय अंतराल पर दोहराव' },
  'weak-key-drill': { tier: 'pro', en: 'Adaptive weak-key drills', hi: 'कमज़ोर कुंजियों के अनुकूल अभ्यास' },
  'full-history': { tier: 'pro', en: 'Full test history (free shows the last 10)', hi: 'पूरा टेस्ट इतिहास (मुफ़्त में पिछले 10)' },
  'history-export': { tier: 'pro', en: 'Export history as CSV', hi: 'इतिहास को CSV में निकालें' },
};

export const FREE_HISTORY_LIMIT = 10;

export function canUse(feature: HindiFeature, pro: boolean): boolean {
  return HINDI_FEATURES[feature].tier === 'free' || pro;
}
