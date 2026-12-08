import { expect, test } from '@playwright/test';
import { phpApiBase } from './php-api-fixture';
import { settlePageVisuals } from './helpers';

const VIEWPORTS = [
  { width: 1440, height: 900, label: '1440x900' },
  { width: 1280, height: 720, label: '1280x720' },
  { width: 390, height: 844, label: '390x844' },
  { width: 844, height: 390, label: '844x390' },
] as const;

test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page, baseURL }) => {
  const api = phpApiBase(baseURL!);
  await page.route(`${api.href}**`, (route) =>
    route.fulfill({ json: { user: null, csrfToken: 'phase1-input-fixture' } }),
  );
  await page.addInitScript(() =>
    localStorage.setItem('sparowtype.opening-animation.enabled', 'false'),
  );
});

for (const vp of VIEWPORTS) {
  test(`Word Invaders real keyboard typing + Caps Lock case-insensitive matching at ${vp.label}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/arcade/word-invaders');
    await page.getByRole('combobox', { name: 'Arcade difficulty', exact: true }).selectOption('easy');
    await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();

    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled();
    await settlePageVisuals(page);

    await page.locator('.arcade-target-alternative summary').click();
    const word = (await page.locator('.arcade-target-alternative li').first().textContent())!.split(' · ')[0];

    await input.focus();
    // Type uppercase letters -> case-insensitive default matches without errors
    await input.pressSequentially(word.toUpperCase(), { delay: 18 });
    await expect(input).toHaveValue('');

    await page.getByRole('button', { name: 'End run', exact: true }).click();
    const result = page.getByRole('region', { name: 'Arcade result', exact: true });
    await expect(result).toBeVisible();
    await expect(result).toContainText(`${word.length} / ${word.length}`);
    await expect(result).toContainText('100.0%');
  });

  test(`Ghost GP real keyboard typing + required Backspace error correction at ${vp.label}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/arcade/ghost-gp');
    await page.getByRole('combobox', { name: 'Arcade difficulty', exact: true }).selectOption('easy');
    await page.getByRole('button', { name: 'Play Ghost GP', exact: true }).click();

    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled();

    await page.locator('.arcade-target-alternative summary').click();
    const word = (await page.locator('.arcade-target-alternative li').first().textContent())!.split(' · ')[0];

    await input.focus();
    await input.pressSequentially(word[0], { delay: 15 });
    // Intentional mistake on 2nd char, then Backspace to fix, then finish word
    const wrong = word[1] === 'z' ? 'q' : 'z';
    await input.pressSequentially(wrong, { delay: 15 });
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await input.press('Backspace');
    await input.pressSequentially(word.slice(1), { delay: 15 });
    await expect(input).toHaveValue('');

    await page.getByRole('button', { name: 'End run', exact: true }).click();
    const result = page.getByRole('region', { name: 'Arcade result', exact: true });
    await expect(result).toBeVisible();
    await expect(result).toContainText(`${word.length} / ${word.length + 1}`);
  });

  test(`Signal Run real keyboard typing + Enter commit at ${vp.label}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/games');
    await page.getByRole('button', { name: 'Start calm journey', exact: true }).click();

    const input = page.getByRole('textbox', { name: 'Your word', exact: true });
    await expect(input).toBeFocused();
    const targetWord = (await page.getByTestId('game-target').getAttribute('aria-label'))!.replace(
      'Target word: ',
      '',
    );

    await input.pressSequentially(targetWord, { delay: 15 });
    await input.press('Enter');
    await expect(page.getByTestId('game-gates')).toHaveText('1 / 18');
    await expect(page.getByTestId('game-accuracy')).toHaveText('100.0%');
  });
}

test('mobile soft-keyboard insertText and insertLineBreak work cleanly across Word Invaders and Signal Run', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });

  // 1. Word Invaders mobile soft-keyboard insertText + insertLineBreak
  await page.goto('/arcade/word-invaders');
  await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
  const arcadeInput = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
  await page.locator('.arcade-target-alternative summary').click();
  const word = (await page.locator('.arcade-target-alternative li').first().textContent())!.split(' · ')[0];

  await arcadeInput.focus();
  for (const ch of word) {
    await arcadeInput.evaluate((el, char) => {
      el.dispatchEvent(
        new InputEvent('beforeinput', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: char,
        }),
      );
      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          inputType: 'insertText',
          data: char,
        }),
      );
    }, ch);
  }
  await expect(arcadeInput).toHaveValue('');

  // Mobile soft-keyboard Enter (insertLineBreak) triggers EMP / stays prevented without accuracy corruption
  const lineBreakPrevented = await arcadeInput.evaluate((el) => {
    const ev = new InputEvent('beforeinput', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertLineBreak',
    });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  });
  expect(lineBreakPrevented).toBe(true);

  await page.getByRole('button', { name: 'End run', exact: true }).click();
  const result = page.getByRole('region', { name: 'Arcade result', exact: true });
  await expect(result).toContainText(`${word.length} / ${word.length}`);
  await expect(result).toContainText('100.0%');

  // 2. Signal Run mobile soft-keyboard insertText + insertLineBreak commit
  await page.goto('/games');
  await page.getByRole('button', { name: 'Start calm journey', exact: true }).click();
  const signalInput = page.getByRole('textbox', { name: 'Your word', exact: true });
  const gateWord = (await page.getByTestId('game-target').getAttribute('aria-label'))!.replace(
    'Target word: ',
    '',
  );

  await signalInput.evaluate((el, fullWord) => {
    const field = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    let built = '';
    for (const ch of fullWord) {
      field.setSelectionRange(built.length, built.length);
      field.dispatchEvent(
        new InputEvent('beforeinput', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: ch,
        }),
      );
      built += ch;
      setter.call(field, built);
      field.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          inputType: 'insertText',
          data: ch,
        }),
      );
    }
    const enterEv = new InputEvent('beforeinput', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertLineBreak',
    });
    field.dispatchEvent(enterEv);
  }, gateWord);

  await expect(page.getByTestId('game-gates')).toHaveText('1 / 18');
  await expect(page.getByTestId('game-accuracy')).toHaveText('100.0%');
});

test('?debug=input telemetry overlay measures p50 and p95 keydown->paint latency within one frame', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/arcade/word-invaders?debug=input');
  await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();

  const overlay = page.getByTestId('input-debug-overlay');
  await expect(overlay).toBeVisible();

  const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
  await input.focus();

  // Type 3 complete words at natural cadence (~25 ms between keys) so >= 12 rAF paint samples are recorded
  for (let w = 0; w < 3; w++) {
    const summaryOpen = await page.locator('.arcade-target-alternative').evaluate((el) => (el as HTMLDetailsElement).open);
    if (!summaryOpen) {
      await page.locator('.arcade-target-alternative summary').click();
    }
    const word = (await page.locator('.arcade-target-alternative li').first().textContent())!.split(' · ')[0];
    for (const ch of word) {
      await input.press(ch);
      await page.waitForTimeout(24);
    }
  }

  // Allow final rAF sample + 200ms overlay refresh tick
  await page.waitForTimeout(260);

  const p50Text = (await page.getByTestId('input-latency-p50').textContent()) ?? '';
  const p95Text = (await page.getByTestId('input-latency-p95').textContent()) ?? '';
  const longTasksText = (await page.getByTestId('input-long-tasks').textContent()) ?? '0';
  const metricsText = (await page.getByTestId('input-debug-metrics').textContent()) ?? '';
  const intentsCount = await page.getByTestId('input-debug-intents').locator('li').count();

  const p50Ms = Number.parseFloat(p50Text);
  const p95Ms = Number.parseFloat(p95Text);

  expect(Number.isFinite(p50Ms)).toBe(true);
  expect(Number.isFinite(p95Ms)).toBe(true);
  expect(p95Ms).toBeLessThanOrEqual(16.7);
  expect(intentsCount).toBeGreaterThan(0);

  const report = {
    viewport: '1280x720',
    p50Text,
    p95Text,
    p50Ms,
    p95Ms,
    longTasks: Number.parseInt(longTasksText, 10),
    intentsShown: intentsCount,
    rawMetricsText: metricsText,
  };
  console.log('GATE1_DEBUG_INPUT_OVERLAY=' + JSON.stringify(report));
  await info.attach('gate1-debug-input-overlay', {
    contentType: 'application/json',
    body: JSON.stringify(report, null, 2),
  });
});
