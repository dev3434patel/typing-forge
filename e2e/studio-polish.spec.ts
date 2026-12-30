import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { THEMES } from '../src/lib/themes';
import { ADSENSE_SCRIPT_ORIGIN } from '../src/lib/ads/adsense-loader';
import axe from 'axe-core';
import { settlePageVisuals, focusTyping, openTestSettings } from './helpers';
import { axeSource } from './axe';

test.beforeEach(async ({ page }) => { await page.addInitScript(() => localStorage.setItem('sparowtype.opening-animation.enabled', 'false')); });
test('studio themes, local JSON and Hindi navigation survive reload without network fonts', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  const applicationOrigin = new URL(baseURL!).origin;
  // The page's side ads request exactly this one script. Any other outside request, fonts included, still fails.
  const adLoader = `${ADSENSE_SCRIPT_ORIGIN}/pagead/js/adsbygoogle.js`;
  await page.route(url => url.origin + url.pathname === adLoader, route => route.abort());
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== applicationOrigin && url.origin + url.pathname !== adLoader) foreign.push(url.href);
  });
  await page.goto('/studio');
  await page.getByRole('button', { name: 'Skyline', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'skyline');
  await page.getByLabel('Paste a saved theme', { exact: true }).fill(JSON.stringify(THEMES[0]));
  await page.getByRole('button', { name: 'Use this theme', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'local-custom');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'local-custom');
  await page.getByRole('combobox', { name: 'Language of the menus', exact: true }).selectOption('hi');
  await expect(page.getByRole('heading', { name: 'अभ्यास स्टूडियो', exact: true })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await page.getByRole('combobox', { name: 'मेन्यू की भाषा', exact: true }).selectOption('en');
  await page.getByRole('button', { name: 'Undo all choices on this page', exact: true }).click();
  expect(foreign).toEqual([]);
});
test('font validation rejects foreign files, accepts local WOFF2 and restores defaults', async ({ page }) => {
  await page.goto('/studio');
  const upload = page.locator('input[type="file"][aria-label="Your own font for the text"]');
  await upload.setInputFiles({ name: 'bad.woff2', mimeType: 'font/woff2', buffer: Buffer.from('not a font') });
  await expect(page.locator('main').getByRole('status')).toContainText('WOFF2');
  const font = await readFile('public/fonts/jetbrains-mono-latin-wght-normal.woff2');
  await upload.setInputFiles({ name: 'local.woff2', mimeType: 'font/woff2', buffer: font });
  await expect(page.getByRole('button', { name: 'Use the normal font again', exact: true })).toBeEnabled();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--practice-font'))).toBe('SparowLocalPractice');
  await page.getByRole('button', { name: 'Use the normal font again', exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--practice-font'))).toBe('');
});
test('classic preset keeps its content pool and input after rotation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await openTestSettings(page);
  await page.getByRole('button', { name: 'Classic 60s: 200 common English words', exact: true }).click();
  const input = await focusTyping(page);
  const prefix = (await page.getByTestId('typing-target').textContent())!.slice(0, 12);
  await input.pressSequentially(prefix, { delay: 20 });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(input).toHaveValue(prefix);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
for (const width of [390, 1440]) test(`studio accessibility at${width}px including RTL pseudo-locale`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  // Not offered to visitors any more; still here to try the page from right to left.
  await page.addInitScript(() => localStorage.setItem('sparowtype.ui-locale.v1', 'ar-XB'));
  await page.goto('/studio');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await settlePageVisuals(page);
  await page.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (context: string, options: unknown) => Promise<{ violations: unknown[] }> } }).axe;
    return (await axe.run('#main-content', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } })).violations;
  });
  expect(violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
