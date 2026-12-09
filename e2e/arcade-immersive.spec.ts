import { expect, test, type Page } from '@playwright/test';
import { phpApiBase } from './php-api-fixture';
import { settlePageVisuals } from './helpers';

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page, baseURL }) => {
  const api = phpApiBase(baseURL!);
  await page.route(`${api.href}**`, route => route.fulfill({ json: { user: null, csrfToken: 'arcade-guest-fixture' } }));
  await page.addInitScript(() => localStorage.setItem('sparowtype.opening-animation.enabled', 'false'));
});

async function startWordInvaders(page: Page) {
  await page.goto('/arcade/word-invaders');
  await page.getByRole('combobox', { name: 'Arcade difficulty', exact: true }).selectOption('easy');
  await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
  await expect(input).toBeEnabled();
  await settlePageVisuals(page);
  return input;
}

async function firstTargetWord(page: Page) {
  await page.locator('.arcade-target-alternative summary').click({ force: true });
  const text = await page.locator('.arcade-target-alternative li').first().textContent();
  return text!.split(' · ')[0].trim();
}

test('Word Invaders full screen fills the window, keeps typing focus and still scores real words', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const input = await startWordInvaders(page);
  const toggle = page.getByRole('button', { name: 'Full screen', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const before = await page.locator('.arcade-canvas').boundingBox();

  const word = await firstTargetWord(page);
  await toggle.click();
  const player = page.locator('.arcade-player');
  await expect(player).toHaveAttribute('data-immersive', 'true');
  await expect(page.getByRole('button', { name: 'Exit full screen', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(input).toBeFocused();

  const box = await player.boundingBox();
  expect(box).toMatchObject({ x: 0, y: 0, width: 1280, height: 720 });
  const canvas = await page.locator('.arcade-canvas').boundingBox();
  expect(canvas!.height).toBeGreaterThan(before!.height);
  expect(canvas!.height).toBeGreaterThan(720 * 0.6);
  // Help line and input chrome are gone; the target strip stays.
  await expect(page.locator('#arcade-input-help')).toBeHidden();
  await expect(page.locator('.arcade-key-feedback')).toBeVisible();

  const wordsBefore = Number(await page.locator('.arcade-metrics > div').filter({ hasText: 'Words' }).locator('dd').textContent());
  for (const letter of word) await page.keyboard.press(letter);
  await page.screenshot({ path: info.outputPath('word-invaders-immersive.png') });
  await expect
    .poll(async () => Number(await page.locator('.arcade-metrics > div').filter({ hasText: 'Words' }).locator('dd').textContent()))
    .toBeGreaterThan(wordsBefore);

  // The choice survives a reload, and exiting restores the page layout.
  await page.reload();
  await startWordInvaders(page);
  await expect(page.locator('.arcade-player')).toHaveAttribute('data-immersive', 'true');
  await page.getByRole('button', { name: 'Exit full screen', exact: true }).click();
  await expect(page.locator('.arcade-player')).toHaveAttribute('data-immersive', 'false');
  expect(await page.evaluate(() => localStorage.getItem('sparowtype.arcade.immersive.v1'))).toBe('0');
});

test('full screen works on a phone in landscape without hiding the input from assistive tech', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const input = await startWordInvaders(page);
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveAccessibleName('Arcade typing input');
  const canvas = await page.locator('.arcade-canvas').boundingBox();
  expect(canvas!.y + canvas!.height).toBeLessThanOrEqual(390);
  expect(canvas!.height).toBeGreaterThanOrEqual(160);
  // Power-ups and the on-screen keyboard button stay reachable in full screen.
  await expect(page.locator('.arcade-tools')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Focus typing / open mobile keyboard', exact: true })).toBeVisible();
  // Tapping the playfield returns focus to typing.
  await input.blur();
  await expect(input).not.toBeFocused();
  await page.locator('.arcade-canvas').click({ position: { x: 40, y: 40 } });
  await expect(input).toBeFocused();
});
