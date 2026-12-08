import { expect, test } from '@playwright/test';
import { phpApiBase } from './php-api-fixture';
import { settlePageVisuals } from './helpers';

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page, baseURL }) => {
  const api = phpApiBase(baseURL!);
  await page.route(`${api.href}**`, route => route.fulfill({ json: { user: null, csrfToken: 'game-experience-fixture' } }));
  await page.addInitScript(() => localStorage.setItem('sparowtype.opening-animation.enabled', 'false'));
});

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1440, height: 900 }]) {
  test(`playfield and native input fit together at ${viewport.width} × ${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/arcade/word-invaders');
    await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeVisible(); await settlePageVisuals(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    const scene = await page.locator('.arcade-canvas').boundingBox(), field = await input.boundingBox();
    expect(scene).not.toBeNull(); expect(field).not.toBeNull();
    expect(scene!.y).toBeGreaterThanOrEqual(0);
    expect(scene!.y + scene!.height).toBeLessThanOrEqual(viewport.height);
    expect(field!.y + field!.height).toBeLessThanOrEqual(viewport.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('resizing a locked word and changing game options preserve input and recorded accuracy', async ({ page }) => {
  await page.goto('/arcade/word-invaders');
  await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
  await page.locator('.arcade-target-alternative summary').click();
  const word = (await page.locator('.arcade-target-alternative li').first().textContent())!.split(' · ')[0];
  const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
  await input.pressSequentially(word[0]);
  await input.pressSequentially('#');
  await expect(input).toHaveValue(word[0]);
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('.arcade-key-feedback')).toContainText('incorrect attempt recorded');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(input).toHaveValue(word[0]);
  await page.getByText('Game options', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Focus Mode', exact: true }).check();
  const volume = page.getByRole('slider', { name: 'Game sound volume', exact: true });
  await volume.focus(); await volume.press('Home');
  for (let step = 0; step < 5; step++) await volume.press('ArrowRight');
  await expect(volume).toHaveValue('0.25');
  await page.getByText('Game options', { exact: true }).click();
  await input.pressSequentially(word.slice(1));
  await expect(input).toHaveValue('');
  await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: 'End run', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Arcade result' })).toContainText(`${word.length} / ${word.length + 1}`);
});

for (const game of [{ id: 'word-invaders', name: 'Word Invaders' }, { id: 'daily-gauntlet', name: 'Daily Gauntlet' }]) {
  test(`${game.name} replays in one click with a fresh clock and empty attempt history`, async ({ page }) => {
    await page.goto(`/arcade/${game.id}`);
    await page.getByRole('button', { name: `Play ${game.name}`, exact: true }).click();
    await page.getByText('Game options', { exact: true }).click();
    await page.getByRole('checkbox', { name: 'Focus Mode', exact: true }).check();
    await page.getByText('Game options', { exact: true }).click();
    await page.getByRole('textbox', { name: 'Arcade typing input', exact: true }).pressSequentially('#');
    await page.getByRole('button', { name: 'End run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Arcade result' })).toContainText('0 / 1');
    await page.getByRole('button', { name: 'Play again', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled(); await expect(input).toHaveValue('');
    await page.getByText('Game options', { exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Focus Mode', exact: true })).toBeChecked();
    await page.getByText('Game options', { exact: true }).click();
    await expect(page.locator('.arcade-metrics > div').filter({ has: page.getByText('Active time', { exact: true }) }).locator('dd')).toHaveText('0.0s');
    await page.getByRole('button', { name: 'End run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Arcade result' })).toContainText('0 / 0');
  });
}

test('pressing Enter in arcade input does not inject a newline or corrupt accuracy', async ({ page }) => {
  await page.goto('/arcade/word-invaders');
  await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
  await page.locator('.arcade-target-alternative summary').click();
  const word = (await page.locator('.arcade-target-alternative li').first().textContent())!.split(' · ')[0];
  const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
  await input.focus();
  await input.press('Enter');
  await expect(input).toHaveValue('');
  await input.pressSequentially(word[0]);
  await input.press('Enter');
  await expect(input).toHaveValue(word[0]);
  await expect(input).not.toHaveAttribute('aria-invalid', 'true');
  await input.pressSequentially(word.slice(1));
  await expect(input).toHaveValue('');
  await page.getByRole('button', { name: 'End run', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Arcade result' })).toContainText(`${word.length} / ${word.length}`);
  await expect(page.getByRole('region', { name: 'Arcade result' })).toContainText('100.0%');
});
