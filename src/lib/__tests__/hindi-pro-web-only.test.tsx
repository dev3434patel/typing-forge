import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/components/layout/Header', () => ({ Header: () => null }));
vi.mock('@/components/layout/Footer', () => ({ Footer: () => null }));
vi.mock('@/components/ads/LazyAdSlot', () => ({ LazyAdSlot: () => null }));
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function pages(target: string) {
  vi.resetModules();
  vi.stubEnv('VITE_DEPLOYMENT_TARGET', target);
  const { default: Tutor } = await import('@/pages/hindi/HindiTutorPage');
  const { Setup } = await import('@/components/hindi/Setup');
  const { useHindiPro } = await import('@/components/hindi/useEntitlement');
  const { defaultSetup, resolveLayout, resolvePreset } = await import('@/components/hindi/setup-model');
  const setup = defaultSetup(), preset = resolvePreset(setup), layout = resolveLayout(setup, preset), nothing = () => undefined;
  const Start = () => { const { pro, signedIn } = useHindiPro(); return <Setup locale="en" setup={setup} preset={preset} layout={layout} allowedLayouts={[layout]} passage={null} passageFailed={false} onRetryPassage={nothing} backspace pro={pro} signedIn={signedIn} onChange={nothing} onStart={nothing} />; };
  const draw = (path: string, page: ReactElement) => renderToStaticMarkup(<MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>);
  return [draw('/hindi-typing', <Tutor />), draw('/hindi-typing-test', <Start />), draw('/hindi-typing?words=%E0%A4%95%E0%A4%AE%E0%A4%B2', <Tutor />)];
}

// Pro is given to an account on the server. A site without one has nobody to give it, so everything is open there.
it('opens every feature, without a Pro label, where there is no server', async () => {
  const [tutor, test, words] = await pages('vercel');
  for (const html of [tutor, test, words]) expect(html).not.toMatch(/title="Pro feature"|Pro features|प्रो सुविधा/);
  expect(test).toMatch(/aria-label="[^"]*own[^"]*"/i);
  expect(test).toMatch(/aria-pressed="false">(?:(?!<\/button>).)*1–60/);
  expect(tutor.match(/role="tab"/g)).toHaveLength(3);
});
it('still shows what Pro has where there is one', async () => {
  const [tutor, test] = await pages('php');
  expect(tutor).toContain('title="Pro feature"');
  expect(test).toContain('title="Pro feature"');
  expect(test).toMatch(/disabled="">(?:(?!<\/button>).)*1–60/);
});
