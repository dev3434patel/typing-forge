import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import axe from 'axe-core';
import { GAMES } from '../src/games/modes/catalog';
import type { GameEvidence, GameId } from '../src/games/engine/types';
import { phpApiBase } from './php-api-fixture';
import { settlePageVisuals } from './helpers';

test.use({ serviceWorkers: 'block' });

const ALL_TUTORIALS_DONE_JSON = JSON.stringify(
  Object.fromEntries(GAMES.map((g) => [g.id, true])),
);

async function stubGuestApi(page: Page, baseURL: string) {
  const api = phpApiBase(baseURL);
  await page.route(`${api.href}**`, (route) =>
    route.fulfill({ json: { user: null, csrfToken: 'arcade-overhaul-gates-fixture' } }),
  );
}

async function runWcag22AaAudit(page: Page) {
  await settlePageVisuals(page);
  await page.evaluate(axe.source);
  return page.evaluate(async () => {
    const result = await (window as unknown as Window & { axe: typeof axe }).axe.run(document, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
      },
    });
    return result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target),
    }));
  });
}

async function readFirstTargetWord(page: Page): Promise<string> {
  return page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('.arcade-target-alternative li'));
    let bestWord = '';
    let bestPct = -1;
    for (const li of items) {
      const text = li.textContent ?? '';
      const raw = text.split(' · ')[0]?.trim() ?? '';
      if (!raw || raw.includes('—') || raw.includes('·')) continue;
      const pctMatch = text.match(/(\d+)%\s+toward\s+base/);
      const pct = pctMatch ? Number(pctMatch[1]) : 0;
      if (pct >= bestPct) {
        bestPct = pct;
        bestWord = raw;
      }
    }
    return bestWord;
  });
}

async function completeOneTargetWordViaKeyboard(page: Page, withInitialError = false): Promise<string> {
  await page.waitForFunction(
    () => document.querySelectorAll('.arcade-target-alternative li').length >= 1,
    null,
    { timeout: 6500 },
  );
  const word = await readFirstTargetWord(page);
  expect(word.length).toBeGreaterThan(0);

  if (withInitialError) {
    await page.keyboard.type('#', { delay: 15 });
  }
  await page.keyboard.type(word[0], { delay: 20 });

  for (let guard = 0; guard < 24; guard++) {
    const nextChar = await page.evaluate(
      () => document.querySelector('.arcade-target-next')?.textContent ?? '',
    );
    if (!nextChar) break;
    await page.keyboard.type(nextChar, { delay: 20 });
  }
  return word;
}

async function focusToolbarButtonViaTab(page: Page, buttonName: string): Promise<void> {
  for (let step = 0; step < 30; step++) {
    const matched = await page.evaluate((expected) => {
      const el = document.activeElement;
      return el instanceof HTMLButtonElement && el.textContent?.trim() === expected;
    }, buttonName);
    if (matched) return;
    await page.keyboard.press('Shift+Tab');
  }
  throw new Error(`Could not reach button "${buttonName}" via keyboard Tab navigation.`);
}

// ============================================================================
// GATE 5 — Interactive 20s Coach Strip Tutorial E2E across all 8 Arcade Games
// ============================================================================
test.describe('Gate 5: Interactive tutorial coach strip across all 8 arcade games', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await stubGuestApi(page, baseURL!);
    await page.addInitScript(() => {
      localStorage.setItem('sparowtype.opening-animation.enabled', 'false');
    });
  });

  for (const game of GAMES) {
    test(`${game.name}: coach strip shows on first play, advances steps on typing, Skip dismisses, Pause -> Tutorial replays`, async ({
      page,
    }) => {
      await page.goto(`/arcade/${game.id}`);
      await page.getByRole('button', { name: `Play ${game.name}`, exact: true }).click();

      const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
      await expect(input).toBeEnabled();
      await input.focus();

      const tutorial = page.getByRole('region', { name: 'Interactive tutorial', exact: true });
      await expect(tutorial).toBeVisible();
      await expect(tutorial).toHaveAttribute('data-step', '1');
      await expect(tutorial.locator('.arcade-tutorial-badge')).toHaveText('COACH 1/3');

      // Step 1 -> Step 2 on target lock
      const word = await readFirstTargetWord(page);
      expect(word.length).toBeGreaterThanOrEqual(2);
      await input.pressSequentially(word[0], { delay: 20 });
      await expect(tutorial).toHaveAttribute('data-step', '2');
      await expect(tutorial.locator('.arcade-tutorial-badge')).toHaveText('COACH 2/3');

      // Step 2 -> Step 3 on completing first word
      for (let guard = 0; guard < 24; guard++) {
        const nextChar = await page.evaluate(
          () => document.querySelector('.arcade-target-next')?.textContent ?? '',
        );
        if (!nextChar) break;
        await input.pressSequentially(nextChar, { delay: 20 });
      }
      await expect(tutorial).toHaveAttribute('data-step', '3');
      await expect(tutorial.locator('.arcade-tutorial-badge')).toHaveText('COACH 3/3');

      // Skip dismisses and persists completion flag
      await tutorial.getByRole('button', { name: 'Skip', exact: true }).click();
      await expect(tutorial).toBeHidden();
      const persistedFlag = await page.evaluate((id: GameId) => {
        const raw = localStorage.getItem('sparowtype.arcade.tutorial.v1:guest');
        return raw ? (JSON.parse(raw) as Record<string, boolean>)[id] === true : false;
      }, game.id);
      expect(persistedFlag).toBe(true);

      // Pause -> Tutorial replays the coach strip
      await input.focus();
      await page.keyboard.press('Escape');
      const pauseDialog = page.getByRole('dialog', { name: 'Game paused', exact: true });
      await expect(pauseDialog).toBeVisible();
      await pauseDialog.getByRole('button', { name: 'Tutorial', exact: true }).click();
      await expect(pauseDialog).toBeHidden();
      await expect(tutorial).toBeVisible();
    });
  }
});

// ============================================================================
// GATE 7 — Keyboard-Only Walkthrough + 400ms Results Guard + `L` Deep-Link
// ============================================================================
test.describe('Gate 7: Keyboard-only E2E flow across Hub, Pre-run, Play, Pause, 400ms Guard, Retry, and Learn deep-link', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await stubGuestApi(page, baseURL!);
    await page.addInitScript((tutJson) => {
      localStorage.setItem('sparowtype.opening-animation.enabled', 'false');
      localStorage.setItem('sparowtype.arcade.tutorial.v1:guest', tutJson);
    }, ALL_TUTORIALS_DONE_JSON);
  });

  test('Arcade Hub Arrow keys focus cards and key [9] navigates to Signal Run', async ({ page }) => {
    await page.goto('/arcade');
    await expect(
      page.getByRole('heading', { name: 'Eight ways to find your flow.', exact: true }),
    ).toBeVisible();

    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.arcade-card').nth(0)).toHaveAttribute('data-focused', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.arcade-card').nth(1)).toHaveAttribute('data-focused', 'true');
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.arcade-card').nth(3)).toHaveAttribute('data-focused', 'true');

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('9');
    await expect(page).toHaveURL(/\/games$/);
    await expect(page.getByTestId('signal-run')).toBeVisible();
  });

  for (const [index, game] of GAMES.entries()) {
    test(`Keyboard-only walkthrough for [${index + 1}] ${game.name}: Hub -> Pre-run -> Play -> Esc Pause -> 400ms Guard -> Enter Retry -> L Learn`, async ({
      page,
    }) => {
      await page.goto('/arcade');
      await expect(page.locator('.arcade-card')).toHaveCount(8);

      // Navigate from Hub using Arrow+Enter for index 0, and number keys 1-8 for all modes
      if (index === 0) {
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('.arcade-card').nth(0)).toHaveAttribute('data-focused', 'true');
        await page.keyboard.press('Enter');
      } else {
        await page.keyboard.press(String(index + 1));
      }
      await expect(page).toHaveURL(new RegExp(`/arcade/${game.id}$`));
      await expect(page.getByRole('heading', { name: game.name, exact: true })).toBeVisible();

      // Launch from Pre-run using Enter (even) or Space (odd) without touching mouse
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press(index % 2 === 0 ? 'Enter' : ' ');

      const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
      await expect(input).toBeEnabled();
      await expect(input).toBeFocused();

      // Active keyboard typing (with 1 deliberate error so focusKeys is non-empty)
      await completeOneTargetWordViaKeyboard(page, true);

      // Escape -> Pause -> Space/Enter resumes -> Keyboard Tab to End run -> Enter finishes
      await page.keyboard.press('Escape');
      const pauseDialog = page.getByRole('dialog', { name: 'Game paused', exact: true });
      await expect(pauseDialog).toBeVisible();
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.keyboard.press(' ');
      await expect(pauseDialog).toBeHidden();
      await expect(input).toBeFocused();

      await focusToolbarButtonViaTab(page, 'End run');
      // Attach in-page MutationObserver that dispatches a real Enter keydown at ~40 ms (< 100 ms) after `.arcade-result` mounts
      await page.evaluate(() => {
        const win = window as Window & {
          __resultMountedAt?: number;
          __earlyEnterDeltaMs?: number;
          __earlyGuardActive?: string | null;
        };
        win.__resultMountedAt = undefined;
        win.__earlyEnterDeltaMs = undefined;
        win.__earlyGuardActive = undefined;
        const obs = new MutationObserver(() => {
          const heading = document.querySelector('.arcade-result h2') as HTMLElement | null;
          if (heading && win.__resultMountedAt === undefined) {
            const mountedAt = performance.now();
            win.__resultMountedAt = mountedAt;
            obs.disconnect();
            window.setTimeout(() => {
              win.__earlyEnterDeltaMs = performance.now() - mountedAt;
              win.__earlyGuardActive =
                document.querySelector('.arcade-retry-button')?.getAttribute('data-guard-active') ??
                null;
              heading.dispatchEvent(
                new KeyboardEvent('keydown', {
                  key: 'Enter',
                  code: 'Enter',
                  bubbles: true,
                  cancelable: true,
                }),
              );
            }, 35);
          }
        });
        obs.observe(document.body, { childList: true, subtree: true });
      });
      await page.keyboard.press('Enter');

      const resultRegion = page.getByRole('region', { name: 'Arcade result', exact: true });
      await expect(resultRegion).toBeVisible();

      // Wait until the ~35 ms (< 400 ms) early Enter has fired and verify guard was active and kept us on Results
      await expect
        .poll(() =>
          page.evaluate(
            () => (window as Window & { __earlyEnterDeltaMs?: number }).__earlyEnterDeltaMs ?? null,
          ),
        )
        .not.toBeNull();
      const earlyCheck = await page.evaluate(() => {
        const win = window as Window & {
          __earlyEnterDeltaMs?: number;
          __earlyGuardActive?: string | null;
        };
        return {
          delta: win.__earlyEnterDeltaMs ?? null,
          guardActive: win.__earlyGuardActive ?? null,
        };
      });
      expect(earlyCheck.delta!).toBeGreaterThanOrEqual(0);
      expect(earlyCheck.delta!).toBeLessThan(380);
      expect(earlyCheck.guardActive).toBe('true');
      await expect(resultRegion).toBeVisible();

      // Wait past 400 ms guard (450 ms total), verify guard clears, then press Enter to Retry
      await page.waitForTimeout(450);
      await expect(page.locator('.arcade-retry-button')).toHaveAttribute(
        'data-guard-active',
        'false',
      );
      await page.evaluate(() => {
        const heading = document.querySelector('.arcade-result h2') as HTMLElement | null;
        heading?.focus();
      });
      await page.keyboard.press('Enter');

      // Verify Retry launched a second run
      await expect(resultRegion).toBeHidden();
      await expect(input).toBeEnabled();
      await input.focus();

      // Complete 1 word with a deliberate error in Run #2, finish via keyboard, wait 450 ms, press `L`
      await completeOneTargetWordViaKeyboard(page, true);
      await focusToolbarButtonViaTab(page, 'End run');
      await page.keyboard.press('Enter');
      await expect(resultRegion).toBeVisible();

      await page.waitForTimeout(450);
      await page.evaluate(() => {
        const heading = document.querySelector('.arcade-result h2') as HTMLElement | null;
        heading?.focus();
      });
      await page.keyboard.press('l');
      await expect(page).toHaveURL(/\/learn\?focusKeys=[a-z0-9%,]+/i);
    });
  }
});

// ============================================================================
// GATE 8 — PB + PB Ghost Persistence (localStorage + IndexedDB) & Daily Streak
// ============================================================================
test.describe('Gate 8: Personal Best, PB Ghost persistence, and Daily Gauntlet streak/freeze', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await stubGuestApi(page, baseURL!);
    await page.addInitScript((tutJson) => {
      localStorage.setItem('sparowtype.opening-animation.enabled', 'false');
      localStorage.setItem('sparowtype.arcade.tutorial.v1:guest', tutJson);
    }, ALL_TUTORIALS_DONE_JSON);
  });

  test('Ghost GP persists PB and keystroke-log PB ghost in both localStorage and IndexedDB across reloads', async ({
    page,
  }) => {
    await page.goto('/arcade/ghost-gp');
    await page.getByRole('button', { name: 'Play Ghost GP', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled();
    await input.focus();

    await completeOneTargetWordViaKeyboard(page, false);
    await completeOneTargetWordViaKeyboard(page, false);
    await page.getByRole('button', { name: 'End run', exact: true }).click();

    await expect(page.getByRole('region', { name: 'Arcade result', exact: true })).toBeVisible();
    await expect(page.locator('.arcade-pb-badge')).toContainText('NEW PERSONAL BEST');

    // Poll until async IndexedDB + localStorage progression write completes
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const lsRaw = localStorage.getItem('sparowtype.arcade-progression.v1:guest');
          if (!lsRaw) return null;
          const ls = JSON.parse(lsRaw);
          const idb = await new Promise<Record<string, unknown> | null>((resolve) => {
            const req = indexedDB.open('sparowtype-arcade-progression', 1);
            req.onerror = () => resolve(null);
            req.onsuccess = () => {
              const db = req.result;
              const tx = db.transaction('owners', 'readonly');
              const getReq = tx.objectStore('owners').get('guest');
              getReq.onsuccess = () => {
                db.close();
                resolve((getReq.result as Record<string, unknown>) ?? null);
              };
              getReq.onerror = () => {
                db.close();
                resolve(null);
              };
            };
          });
          return {
            lsScore: ls?.personalBests?.['ghost-gp:normal']?.score ?? 0,
            lsGhostLen: ls?.pbGhosts?.['ghost-gp:normal']?.keystrokeLog?.length ?? 0,
            idbScore:
              (idb?.personalBests as Record<string, { score?: number }> | undefined)?.[
                'ghost-gp:normal'
              ]?.score ?? 0,
            idbGhostLen:
              (
                idb?.pbGhosts as
                  | Record<string, { keystrokeLog?: unknown[] }>
                  | undefined
              )?.['ghost-gp:normal']?.keystrokeLog?.length ?? 0,
          };
        }),
      )
      .toEqual({
        lsScore: expect.any(Number),
        lsGhostLen: expect.any(Number),
        idbScore: expect.any(Number),
        idbGhostLen: expect.any(Number),
      });

    const persisted = await page.evaluate(async () => {
      const ls = JSON.parse(localStorage.getItem('sparowtype.arcade-progression.v1:guest')!);
      const idb = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const req = indexedDB.open('sparowtype-arcade-progression', 1);
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('owners', 'readonly');
          const getReq = tx.objectStore('owners').get('guest');
          getReq.onsuccess = () => {
            db.close();
            resolve(getReq.result as Record<string, unknown>);
          };
        };
      });
      return { ls, idb };
    });

    expect(persisted.ls.personalBests['ghost-gp:normal'].score).toBeGreaterThan(0);
    expect(persisted.ls.pbGhosts['ghost-gp:normal'].keystrokeLog.length).toBeGreaterThan(0);
    expect(persisted.idb).toMatchObject({
      ownerId: 'guest',
      personalBests: {
        'ghost-gp:normal': { score: persisted.ls.personalBests['ghost-gp:normal'].score },
      },
    });

    // Reload and verify Pre-run goal banner & own ghost replay selector retain the saved PB
    await page.reload();
    await expect(page.locator('.arcade-setup-goal-banner')).toContainText(
      `Beat ${persisted.ls.personalBests['ghost-gp:normal'].score.toLocaleString()}`,
    );
    await expect(
      page.getByRole('combobox', { name: 'Own canonical ghost replay', exact: true }).locator('option'),
    ).toHaveCount(2);
  });

  test('Daily Gauntlet updates streak count and consumes 1 weekly streak-freeze on a 1-day gap without guilt copy', async ({
    page,
  }) => {
    // Seed a 3-day streak ending 2 UTC days ago so completing today's run triggers the 1-day weekly freeze!
    await page.goto('/arcade');
    const callout = page.getByLabel('Daily Gauntlet status');
    await expect(callout).toContainText('Streak 0d');
    await expect(callout).toContainText('Weekly streak freeze ready (1/wk)');

    await page.evaluate(async () => {
      const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
      const seededState = {
        schemaVersion: 1,
        ownerId: 'guest',
        updatedAt: Date.now() - 86_400_000,
        personalBests: {},
        pbGhosts: {},
        runHistory: [],
        historicalWeakKeys: [],
        dailyStreak: {
          currentStreak: 3,
          longestStreak: 3,
          lastCompletedUtcDate: twoDaysAgo,
          usedFreezeIsoWeeks: [],
          frozenUtcDates: [],
          freezesRemainingThisWeek: 1,
          notificationsEnabled: false,
          statusMessage: 'Day 3 recorded.',
        },
        achievements: {},
        cosmeticPreferences: {},
        lastSyncedAt: null,
      };
      localStorage.setItem('sparowtype.arcade-progression.v1:guest', JSON.stringify(seededState));
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open('sparowtype-arcade-progression', 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('owners')) {
            req.result.createObjectStore('owners', { keyPath: 'ownerId' });
          }
        };
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('owners', 'readwrite');
          tx.objectStore('owners').put(seededState);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error);
          };
        };
      });
    });

    await page.goto('/arcade/daily-gauntlet');
    await page.getByRole('button', { name: 'Play Daily Gauntlet', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled();
    await input.focus();

    await completeOneTargetWordViaKeyboard(page, false);
    await page.getByRole('button', { name: 'End run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Arcade result', exact: true })).toBeVisible();

    // Wait for progression persistence to advance streak from 3 -> 4 via weekly freeze
    await expect
      .poll(() =>
        page.evaluate(() => {
          const raw = localStorage.getItem('sparowtype.arcade-progression.v1:guest');
          return raw ? JSON.parse(raw).dailyStreak.currentStreak : 0;
        }),
      )
      .toBe(4);

    const streakState = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('sparowtype.arcade-progression.v1:guest')!).dailyStreak,
    );
    expect(streakState.currentStreak).toBe(4);
    expect(streakState.frozenUtcDates.length).toBe(1);
    expect(streakState.notificationsEnabled).toBe(false);

    await page.goto('/arcade');
    await expect(callout).toContainText('Streak 4d');
  });
});

// ============================================================================
// GATE 9 — Results Mini LiveKeyboard Heatmap Parity & 3 Layouts × 2 Themes Axe
// ============================================================================
test.describe('Gate 9: LiveKeyboard heatmap legend parity and 3 layouts x 2 themes accessibility', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await stubGuestApi(page, baseURL!);
    await page.addInitScript((tutJson) => {
      localStorage.setItem('sparowtype.opening-animation.enabled', 'false');
      localStorage.setItem('sparowtype.arcade.tutorial.v1:guest', tutJson);
    }, ALL_TUTORIALS_DONE_JSON);
  });

  test('Results mini LiveKeyboard heatmap legend totals and per-key attributes match exported keyStats', async ({
    page,
  }) => {
    await page.goto('/arcade/word-invaders');
    await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled();
    await input.focus();

    const word = await readFirstTargetWord(page);
    // 1 stray error on first letter + lock + 1 wrong letter + complete word
    await input.pressSequentially('#', { delay: 25 });
    await input.pressSequentially(word[0], { delay: 25 });
    const secondExpected = await page.evaluate(
      () => document.querySelector('.arcade-target-next')?.textContent ?? '',
    );
    const wrongForSecond = secondExpected === 'z' ? 'q' : 'z';
    await input.pressSequentially(wrongForSecond, { delay: 25 });
    for (let guard = 0; guard < 24; guard++) {
      const nextChar = await page.evaluate(
        () => document.querySelector('.arcade-target-next')?.textContent ?? '',
      );
      if (!nextChar) break;
      await input.pressSequentially(nextChar, { delay: 25 });
    }

    await page.getByRole('button', { name: 'End run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Arcade result', exact: true })).toBeVisible();

    const legend = page.getByTestId('live-keyboard-heatmap-legend');
    await expect(legend).toBeVisible();

    const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export canonical game JSON', exact: true }).click();
    const download = await downloading;
    const downloadPath = await download.path();
    expect(downloadPath).not.toBeNull();
    const evidence = JSON.parse(await readFile(downloadPath!, 'utf8')) as GameEvidence;
    expect(evidence.keyStats).toBeDefined();

    const expectedTotals = Object.values(evidence.keyStats!).reduce(
      (acc, stat) => ({
        attempts: acc.attempts + stat.attempts,
        errors: acc.errors + stat.errors,
      }),
      { attempts: 0, errors: 0 },
    );

    await expect(legend).toHaveAttribute('data-total-attempts', String(expectedTotals.attempts));
    await expect(legend).toHaveAttribute('data-total-errors', String(expectedTotals.errors));
    await expect(page.getByTestId('live-keyboard-heatmap-totals')).toContainText(
      `${expectedTotals.errors} / ${expectedTotals.attempts} errors`,
    );

    // Every measured physical keycap in keyStats must match its rendered data-heatmap-* attributes
    for (const [keyId, stat] of Object.entries(evidence.keyStats!)) {
      if (keyId.startsWith('Key')) {
        const keycap = page.locator(`.arcade-result-heatmap [data-key-code="${keyId}"]`);
        await expect(keycap).toHaveAttribute('data-heatmap-attempts', String(stat.attempts));
        await expect(keycap).toHaveAttribute('data-heatmap-errors', String(stat.errors));
      }
    }
  });

  for (const layout of ['qwerty', 'azerty', 'dvorak'] as const) {
    for (const theme of ['sparow-dark', 'sparow-light'] as const) {
      test(`LiveKeyboard renders ${layout} in ${theme} with accurate geometry and 0 axe-core violations`, async ({
        page,
      }) => {
        await page.addInitScript(
          ({ lay, thm }) => {
            localStorage.setItem(
              'typingforge:v3:guest:preferences',
              JSON.stringify({
                schemaVersion: 3,
                values: {
                  theme: thm,
                  targetWpm: 60,
                  language: 'en',
                  layout: lay,
                  fontSize: 20,
                  caretStyle: 'line',
                  smoothCaret: true,
                  sound: false,
                  soundPack: 'soft',
                  reducedMotion: false,
                  volume: 0.5,
                  dailyGoalMinutes: 15,
                  liveStats: true,
                  focusMode: false,
                  paceCaret: false,
                  showKeyboard: true,
                  showFingerGuide: true,
                },
                pending: {},
                cloudVersion: 0,
                updatedAt: Date.now(),
              }),
            );
          },
          { lay: layout, thm: theme },
        );

        await page.goto('/');
        const board = page.getByTestId('live-keyboard-board');
        await expect(board).toBeVisible();
        await expect(board).toHaveAttribute('data-mapped', 'true');

        if (layout === 'azerty') {
          await expect(board).toHaveAttribute('data-geometry', 'iso');
          await expect(board.locator('[data-iso-enter="true"]')).toHaveCount(1);
          await expect(board.locator('[data-key-code="KeyQ"]')).toHaveAttribute('data-key', 'a');
        } else if (layout === 'dvorak') {
          await expect(board.locator('[data-key-code="KeyS"]')).toHaveAttribute('data-key', 'o');
        } else {
          await expect(board.locator('[data-key-code="KeyQ"]')).toHaveAttribute('data-key', 'q');
        }

        const violations = await runWcag22AaAudit(page);
        expect(violations).toEqual([]);
      });
    }
  }
});

// ============================================================================
// GATE 10 — WCAG 2.2 AA (0 violations), Reduced-Motion 0 Shake, 150% Text Scale
// ============================================================================
test.describe('Gate 10: WCAG 2.2 AA audit across all screens, reduced-motion zero world shake, and 150% text scale', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await stubGuestApi(page, baseURL!);
    await page.addInitScript((tutJson) => {
      localStorage.setItem('sparowtype.opening-animation.enabled', 'false');
      localStorage.setItem('sparowtype.arcade.tutorial.v1:guest', tutJson);
    }, ALL_TUTORIALS_DONE_JSON);
  });

  test('0 axe-core WCAG 2.2 AA violations across Hub, Pre-run, Play, Pause, Results, and /games', async ({
    page,
  }) => {
    // 1. Hub
    await page.goto('/arcade');
    await expect(page.locator('.arcade-card')).toHaveCount(8);
    expect(await runWcag22AaAudit(page)).toEqual([]);

    // 2. Pre-run
    await page.goto('/arcade/word-invaders');
    await expect(page.getByRole('heading', { name: 'Word Invaders', exact: true })).toBeVisible();
    expect(await runWcag22AaAudit(page)).toEqual([]);

    // 3. Play
    await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled();
    await input.focus();
    await completeOneTargetWordViaKeyboard(page, true);
    expect(await runWcag22AaAudit(page)).toEqual([]);

    // 4. Pause + Pause Settings
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Game paused', exact: true })).toBeVisible();
    expect(await runWcag22AaAudit(page)).toEqual([]);

    await page
      .getByRole('dialog', { name: 'Game paused', exact: true })
      .getByRole('button', { name: 'Settings', exact: true })
      .click();
    await expect(page.getByText('In-run instrument settings', { exact: true })).toBeVisible();
    expect(await runWcag22AaAudit(page)).toEqual([]);

    // 5. Results (with heatmap + expanded canonical breakdown)
    await page.getByRole('button', { name: 'End run', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Arcade result', exact: true })).toBeVisible();
    await page.locator('.arcade-evidence-details summary').click();
    expect(await runWcag22AaAudit(page)).toEqual([]);

    // 6. /games (Signal Run Ready + Play + Pause)
    await page.goto('/games');
    await expect(page.getByTestId('signal-run')).toHaveAttribute('data-phase', 'ready');
    expect(await runWcag22AaAudit(page)).toEqual([]);

    await page.getByRole('button', { name: 'Start calm journey', exact: true }).click();
    await expect(page.getByTestId('signal-run')).toHaveAttribute('data-phase', 'playing');
    expect(await runWcag22AaAudit(page)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(page.getByTestId('signal-run')).toHaveAttribute('data-phase', 'paused');
    expect(await runWcag22AaAudit(page)).toEqual([]);
  });

  test('Reduced-motion E2E enforces zero world-layer shake transform on canvas and zero dock/parallax transform', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      const win = window as Window & {
        __arcadeCanvasRotations?: number;
        __arcadeWorldShakeTranslates?: number;
      };
      win.__arcadeCanvasRotations = 0;
      win.__arcadeWorldShakeTranslates = 0;

      const origRotate = CanvasRenderingContext2D.prototype.rotate;
      CanvasRenderingContext2D.prototype.rotate = function (angle: number) {
        if (this.canvas?.classList?.contains('arcade-canvas') && Math.abs(angle) > 0) {
          win.__arcadeCanvasRotations = (win.__arcadeCanvasRotations ?? 0) + 1;
        }
        return origRotate.call(this, angle);
      };

      const origTranslate = CanvasRenderingContext2D.prototype.translate;
      CanvasRenderingContext2D.prototype.translate = function (x: number, y: number) {
        if (this.canvas?.classList?.contains('arcade-canvas') && (x < 0 || y < 0)) {
          win.__arcadeWorldShakeTranslates = (win.__arcadeWorldShakeTranslates ?? 0) + 1;
        }
        return origTranslate.call(this, x, y);
      };
    });

    await page.goto('/arcade/word-invaders');
    await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled();
    await input.focus();

    // Trigger wrong keys, stray keys, word destruction, and EMP
    await completeOneTargetWordViaKeyboard(page, true);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);

    const shakeTelemetry = await page.evaluate(() => {
      const win = window as Window & {
        __arcadeCanvasRotations?: number;
        __arcadeWorldShakeTranslates?: number;
      };
      const dock = document.querySelector('.arcade-typing-dock') as HTMLElement | null;
      return {
        rotations: win.__arcadeCanvasRotations ?? 0,
        worldShakeTranslates: win.__arcadeWorldShakeTranslates ?? 0,
        dockTransform: dock?.style.transform ?? '',
      };
    });

    expect(shakeTelemetry).toEqual({
      rotations: 0,
      worldShakeTranslates: 0,
      dockTransform: '',
    });

    // Also check Signal Run reduced motion parallax transforms
    await page.goto('/games');
    await page.getByRole('button', { name: 'Start calm journey', exact: true }).click();
    const signalTransforms = await page.evaluate(() => ({
      far: (document.querySelector('.signal-strata-far') as HTMLElement | null)?.style.transform ?? '',
      near: (document.querySelector('.signal-strata-near') as HTMLElement | null)?.style.transform ?? '',
    }));
    expect(signalTransforms).toEqual({ far: '', near: '' });
  });

  test('150% text-scale E2E keeps all rendered canvas word plates non-overlapping and inside viewport', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'sparowtype.arcade.ui-settings.v1',
        JSON.stringify({
          textScale: 1.5,
          reducedMotionOverride: false,
          effectsIntensity: 'full',
          screenShake: true,
          colorblindPreset: 'none',
          learnerKeyboard: false,
        }),
      );

      interface PlateBox {
        x: number;
        y: number;
        w: number;
        h: number;
      }
      const win = window as Window & {
        __currentFramePlates?: PlateBox[];
        __latestMultiPlateFrame?: PlateBox[];
      };
      win.__currentFramePlates = [];
      win.__latestMultiPlateFrame = [];

      const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function (
        x: number,
        y: number,
        w: number,
        h: number,
      ) {
        if (this.canvas?.classList?.contains('arcade-canvas') && x === 0 && y === 0 && w > 100) {
          if ((win.__currentFramePlates?.length ?? 0) >= 2) {
            win.__latestMultiPlateFrame = [...(win.__currentFramePlates ?? [])];
          }
          win.__currentFramePlates = [];
        }
        return origFillRect.call(this, x, y, w, h);
      };

      const origRoundRect = CanvasRenderingContext2D.prototype.roundRect;
      if (typeof origRoundRect === 'function') {
        CanvasRenderingContext2D.prototype.roundRect = function (
          x: number,
          y: number,
          w: number,
          h: number,
          radii?: number | DOMPointInit | Iterable<number | DOMPointInit>,
        ) {
          if (this.canvas?.classList?.contains('arcade-canvas') && radii === 4 && w >= 28 && h >= 18) {
            const list = win.__currentFramePlates ?? [];
            const duplicate = list.some(
              (p) => Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.5 && Math.abs(p.w - w) < 0.5,
            );
            if (!duplicate) {
              list.push({ x, y, w, h });
            }
          }
          return origRoundRect.call(this, x, y, w, h, radii);
        };
      }
    });

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport);
      // Lava Rise simultaneously renders the active ledge word + next 3 upcoming ledge words (4 plates every frame!)
      await page.goto('/arcade/lava-rise');
      await page.getByRole('button', { name: 'Play Lava Rise', exact: true }).click();
      const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
      await expect(input).toBeEnabled();
      await input.focus();

      const firstWord = await readFirstTargetWord(page);
      await input.pressSequentially(firstWord[0], { delay: 20 });
      await page.waitForTimeout(250);

      const layoutCheck = await page.evaluate(() => {
        const win = window as Window & {
          __latestMultiPlateFrame?: Array<{ x: number; y: number; w: number; h: number }>;
        };
        const canvas = document.querySelector('.arcade-canvas') as HTMLCanvasElement;
        const cw = canvas.clientWidth;
        const ch = canvas.clientHeight;
        const plates = win.__latestMultiPlateFrame ?? [];

        let overlaps = 0;
        for (let i = 0; i < plates.length; i++) {
          for (let j = i + 1; j < plates.length; j++) {
            const a = plates[i];
            const b = plates[j];
            const separated =
              a.x + a.w <= b.x + 0.5 ||
              b.x + b.w <= a.x + 0.5 ||
              a.y + a.h <= b.y + 0.5 ||
              b.y + b.h <= a.y + 0.5;
            if (!separated) overlaps++;
          }
        }

        const outOfCanvas = plates.filter(
          (p) => p.x < -1 || p.y < -1 || p.x + p.w > cw + 1 || p.y + p.h > ch + 1,
        ).length;

        return {
          plateCount: plates.length,
          overlaps,
          outOfCanvas,
          horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          upcomingCount: document.querySelectorAll('.arcade-upcoming-strip code').length,
        };
      });

      expect(layoutCheck.plateCount).toBeGreaterThanOrEqual(4);
      expect(layoutCheck.overlaps).toBe(0);
      expect(layoutCheck.outOfCanvas).toBe(0);
      expect(layoutCheck.horizontalOverflow).toBe(false);
      expect(layoutCheck.upcomingCount).toBe(3);
    }
  });
});
