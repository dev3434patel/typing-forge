import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { emptyState, parseSpec, replay } from '@/domain/indic/engine';
import { getLayout } from '@/domain/indic/layouts';
import { getPreset, judge } from '@/domain/indic/presets';
import { scoreTyping } from '@/domain/indic/scoring';
import { IndicTestSurface } from '../IndicTestSurface';
import { IndicResults } from '../IndicResults';
import { LayoutChart } from '../LayoutChart';
import { INDIC_ROUTES } from '../indic-routes';
import { classifyKey, type KeyEventLike } from '../useIndicTest';
import { landingCopy } from '@/components/hindi/landing';
import { SEO_ROUTE_DATA } from '@/lib/seo';

const route = vi.hoisted(() => ({ pathname: '/cpct-typing-test' }));
vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => <a href={to} {...props}>{children}</a>,
  useLocation: () => ({ pathname: route.pathname }),
}));
vi.mock('@/components/layout/Header', () => ({ Header: () => <header /> }));
vi.mock('@/components/layout/Footer', () => ({ Footer: () => <footer /> }));
vi.mock('@/components/ads/LazyAdSlot', () => ({ LazyAdSlot: () => null }));

const key = (overrides: Partial<KeyEventLike>): KeyEventLike => ({
  code: 'KeyA', key: 'a', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, altGraph: false, ...overrides,
});

describe('classifyKey', () => {
  it('types plain and shifted keys', () => {
    expect(classifyKey(key({}))).toEqual({ type: 'type', shift: false, altGraph: false });
    expect(classifyKey(key({ shiftKey: true }))).toEqual({ type: 'type', shift: true, altGraph: false });
  });
  it('treats Ctrl+Alt as AltGr (Windows) but leaves other Ctrl shortcuts to the browser', () => {
    expect(classifyKey(key({ ctrlKey: true, altKey: true }))).toEqual({ type: 'type', shift: false, altGraph: true });
    expect(classifyKey(key({ ctrlKey: true, code: 'KeyC' }))).toEqual({ type: 'pass' });
    expect(classifyKey(key({ metaKey: true }))).toEqual({ type: 'pass' });
  });
  it('leaves plain Alt shortcuts to the browser, but treats Option as AltGr on a Mac', () => {
    expect(classifyKey(key({ altKey: true, code: 'KeyD' }))).toEqual({ type: 'pass' });
    expect(classifyKey(key({ altKey: true, code: 'KeyD', mac: true }))).toEqual({ type: 'type', shift: false, altGraph: true });
    expect(classifyKey(key({ altKey: true, altGraph: true }))).toEqual({ type: 'type', shift: false, altGraph: true });
  });

  it('never captures Tab or function keys', () => {
    expect(classifyKey(key({ code: 'Tab' }))).toEqual({ type: 'pass' });
    expect(classifyKey(key({ code: 'F5' }))).toEqual({ type: 'pass' });
  });
  it('flags an operating-system input method', () => {
    expect(classifyKey(key({ isComposing: true }))).toEqual({ type: 'ime' });
    expect(classifyKey(key({ key: 'Process' }))).toEqual({ type: 'ime' });
  });
  it('handles backspace and swallows Enter', () => {
    expect(classifyKey(key({ code: 'Backspace' }))).toEqual({ type: 'backspace' });
    expect(classifyKey(key({ code: 'Enter' }))).toEqual({ type: 'swallow' });
  });
});

describe('Indic test UI', () => {
  const layout = getLayout('remington-gail');
  const font = '"Noto Sans Devanagari", sans-serif';

  it('shows the passage and the text typed so far', () => {
    const engine = replay(layout, [...'fdrkc'].map((char) => parseSpec(char === 'f' ? 'KeyF' : char === 'd' ? 'KeyD' : char === 'r' ? 'KeyR' : char === 'k' ? 'KeyK' : 'KeyC')));
    const html = renderToStaticMarkup(
      <IndicTestSurface passage="किताब पढ़ो" engine={engine} phase="running" fontStack={font} lang="hi" highlightCurrentWord colourTypedWords remainingMs={61_000} notice={null} onKeyDown={() => undefined} onFinish={() => undefined} />,
    );
    expect(html).toContain('किताब');
    expect(html).toContain('role="textbox"');
    expect(html).toContain('1:01');
  });

  it('explains mistakes in the result', () => {
    const preset = getPreset('cpct-hindi');
    const score = scoreTyping({ passage: 'सरकार ने नई योजना शुरू की', typed: 'सरकार नई योजना शुरु की', elapsedMs: 60_000, keyDepressions: 40, rules: preset.rules });
    const html = renderToStaticMarkup(<IndicResults result={{ score, verdict: judge(preset, score) }} preset={preset} fontStack={font} lang="hi" onRetry={() => undefined} onNewPassage={() => undefined} />);
    expect(html).toContain('Net speed');
    expect(html).toContain('Word left out');
    expect(html).toContain('Wrong word');
    expect(html).toContain('Not yet: CPCT Hindi (Madhya Pradesh)');
  });

  it('draws the keyboard chart with Hindi letters', () => {
    const html = renderToStaticMarkup(<LayoutChart layout={layout} fontStack={font} />);
    expect(html).toContain('क');
    expect(html).toContain('Remington GAIL');
  });

  it('starts empty', () => {
    expect(emptyState().text).toBe('');
  });
});

describe('Indic routes', () => {
  it('every route has SEO data with an h1, intro and FAQ', () => {
    for (const config of INDIC_ROUTES) {
      const data = SEO_ROUTE_DATA[config.path];
      expect(data, config.path).toBeDefined();
      expect(data.h1.length).toBeGreaterThan(5);
      expect(data.intro?.length ?? 0).toBeGreaterThan(20);
      // Hindi pages keep their FAQ in the landing copy (src/domain/indic/landing/content.json).
      const faq = data.landing ? landingCopy(data.landing, data.lang ?? 'en')?.faq : data.faq;
      expect(faq?.length ?? 0, config.path).toBeGreaterThan(1);
      expect(data.description.length).toBeLessThanOrEqual(240);
    }
  });

  it('renders the CPCT page with its preset selected', async () => {
    route.pathname = '/cpct-typing-test';
    const { default: IndicTypingTest } = await import('@/pages/IndicTypingTest');
    const html = renderToStaticMarkup(<IndicTypingTest />);
    expect(html).toContain('CPCT Hindi typing test');
    expect(html).toMatch(/<option value="cpct-hindi" selected="">/);
    expect(html).toContain('Remington GAIL (Mangal)');
  });

  it('renders the Gujarati page with the Gujarati layout', async () => {
    route.pathname = '/gujarati-typing-test';
    const { default: IndicTypingTest } = await import('@/pages/IndicTypingTest');
    const html = renderToStaticMarkup(<IndicTypingTest />);
    expect(html).toContain('Gujarati typing test');
    expect(html).toContain('InScript Gujarati');
  });
});
