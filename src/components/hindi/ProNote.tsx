import { HINDI_FEATURES, type HindiFeature } from '@/domain/indic/plans';
import type { HindiUiLocale } from './i18n';

/** Small "Pro" label, and the note shown where a Pro feature would be. No payment flow: Pro is granted. */
export function ProBadge({ locale }: { locale: HindiUiLocale }) {
  return (
    <span className="hx-badge" title={locale === 'hi' ? 'प्रो सुविधा' : 'Pro feature'}>
      Pro
    </span>
  );
}

export function ProNote({ feature, locale, signedIn }: { feature: HindiFeature; locale: HindiUiLocale; signedIn: boolean }) {
  const info = HINDI_FEATURES[feature];
  return (
    <p className="hx-note">
      <ProBadge locale={locale} /> {info[locale]}.{' '}
      {locale === 'hi'
        ? signedIn
          ? 'प्रो सुविधाएँ अभी SparowTyping टीम द्वारा खाते पर दी जाती हैं।'
          : 'प्रो सुविधाओं के लिए साइन इन करें। ये अभी SparowTyping टीम द्वारा खाते पर दी जाती हैं।'
        : signedIn
          ? 'Pro features are currently given to accounts by the SparowTyping team.'
          : 'Sign in to use Pro features. They are currently given to accounts by the SparowTyping team.'}
    </p>
  );
}
