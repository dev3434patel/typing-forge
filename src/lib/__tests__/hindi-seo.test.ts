import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import content from '@/domain/indic/landing/content.json';
import seo from '../seo-routes.json';
import { hindiSeoEntries } from '../../../scripts/sync-hindi-seo.mjs';

const routes = seo.routes as Record<string, unknown>;
const expected = hindiSeoEntries(content) as Record<string, unknown>;
const app = readFileSync(new URL('../../App.tsx', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../../../public/sw.js', import.meta.url), 'utf8');

describe('Hindi pages SEO', () => {
  it('has English and /hi/ entries for all 11 landing pages', () => {
    expect(Object.keys(expected)).toHaveLength(22);
  });

  it.each(Object.keys(expected))('%s matches the landing copy (run node scripts/sync-hindi-seo.mjs)', (route) => {
    expect(routes[route]).toEqual(expected[route]);
  });

  it.each(Object.keys(expected))('%s is routed in the app and cached for offline use', (route) => {
    expect(app).toContain(`path="${route}"`);
    expect(worker).toContain(`"${route}"`);
  });

  it('keeps every title and description within search snippet lengths', () => {
    for (const [route, entry] of Object.entries(expected) as [string, { title: string; description: string }][]) {
      expect(entry.title.length, route).toBeLessThanOrEqual(75);
      expect(entry.description.length, route).toBeLessThanOrEqual(175);
    }
  });
});
