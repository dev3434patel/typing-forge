import { useLocation } from 'react-router-dom';
import { getUiLocale, useTranslation, type UiLocale } from '@/i18n';

/** The account speaks Hindi to whoever chose Hindi for the menus, and on the Hindi pages under /hi. */
export const accountLang = (pathname: string, locale: UiLocale = getUiLocale()): 'en' | 'hi' => (locale === 'hi' || /(^|\/)hi(\/|$)/u.test(pathname) ? 'hi' : 'en');
export function useAccountLang() {
  const { locale } = useTranslation();
  return accountLang(useLocation().pathname, locale);
}
