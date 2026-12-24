import content from '@/domain/indic/landing/content.json';
import type { HindiUiLocale } from './i18n';

/** Landing copy for the Hindi pages (src/domain/indic/landing/content.json), keyed by English path. */
export interface LandingSection {
  h2: string;
  paragraphs?: string[];
  bullets?: string[];
}
export interface LandingCopy {
  title: string;
  description: string;
  h1: string;
  intro: string;
  sections: LandingSection[];
  faq: { q: string; a: string }[];
  breadcrumb: string;
}

const LANDING = content as unknown as Record<string, Record<HindiUiLocale, LandingCopy>>;
export const LANDING_PATHS: readonly string[] = Object.keys(LANDING);

export function landingCopy(path: string, locale: HindiUiLocale): LandingCopy | null {
  return LANDING[path]?.[locale] ?? null;
}

/** Test pages and the exam or layout each one preselects. */
export interface HindiTestRoute {
  path: string;
  preset: string;
  layout: string;
  /** The general page remembers the visitor's last setup; dedicated pages always open on their own exam. */
  remember?: boolean;
}

export const HINDI_TEST_ROUTES: readonly HindiTestRoute[] = [
  { path: '/hindi-typing-test', preset: 'practice-10', layout: 'remington-gail', remember: true },
  { path: '/mangal-typing-test', preset: 'practice-10', layout: 'inscript-hindi' },
  { path: '/remington-gail-typing-test', preset: 'practice-10', layout: 'remington-gail' },
  { path: '/inscript-hindi-typing-test', preset: 'practice-10', layout: 'inscript-hindi' },
  { path: '/krutidev-typing-test', preset: 'practice-10', layout: 'krutidev' },
  { path: '/cpct-typing-test', preset: 'cpct-hindi', layout: 'remington-gail' },
  { path: '/ssc-chsl-hindi-typing-test', preset: 'ssc-chsl-hindi', layout: 'inscript-hindi' },
  { path: '/rrb-ntpc-hindi-typing-test', preset: 'rrb-ntpc-hindi', layout: 'remington-gail' },
];
