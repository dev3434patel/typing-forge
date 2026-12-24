import type { IndicLanguageId } from '@/domain/indic/types';

/** Public Indic typing routes. Each one preselects a language, layout and preset. */
export interface IndicRouteConfig {
  path: string;
  language: IndicLanguageId;
  layout: string;
  preset: string;
  /** Hub page: lets the visitor switch between every language in place. */
  hub?: boolean;
}

export const INDIC_ROUTES: readonly IndicRouteConfig[] = [
  { path: '/hindi-typing-test', language: 'hi', layout: 'remington-gail', preset: 'practice-10' },
  { path: '/mangal-typing-test', language: 'hi', layout: 'inscript-hindi', preset: 'practice-10' },
  { path: '/remington-gail-typing-test', language: 'hi', layout: 'remington-gail', preset: 'practice-10' },
  { path: '/krutidev-typing-test', language: 'hi', layout: 'krutidev', preset: 'practice-10' },
  { path: '/cpct-typing-test', language: 'hi', layout: 'remington-gail', preset: 'cpct-hindi' },
  { path: '/ssc-chsl-hindi-typing-test', language: 'hi', layout: 'inscript-hindi', preset: 'ssc-chsl-hindi' },
  { path: '/gujarati-typing-test', language: 'gu', layout: 'inscript-gujarati', preset: 'practice-5' },
  { path: '/marathi-typing-test', language: 'mr', layout: 'inscript-marathi', preset: 'practice-5' },
  { path: '/indian-language-typing-test', language: 'hi', layout: 'inscript-hindi', preset: 'practice-5', hub: true },
];

/** Dedicated page for a language, when there is one. */
export const LANGUAGE_PAGES: Readonly<Partial<Record<IndicLanguageId, string>>> = {
  hi: '/hindi-typing-test',
  gu: '/gujarati-typing-test',
  mr: '/marathi-typing-test',
};
