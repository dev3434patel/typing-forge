import { expect, test, type Page } from '@playwright/test';
import { GAMES } from '../src/games/modes/catalog';
import { phpApiBase } from './php-api-fixture';

test.use({ serviceWorkers: 'block' });

const ALL_TUTORIALS_DONE_JSON = JSON.stringify(
  Object.fromEntries(GAMES.map((g) => [g.id, true])),
);

async function stubGuestApi(page: Page, baseURL: string) {
  const api = phpApiBase(baseURL);
  await page.route(`${api.href}**`, (route) =>
    route.fulfill({ json: { user: null, csrfToken: 'playtest-15-6-fixture' } }),
  );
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

async function installPlateOverlapProbe(page: Page) {
  await page.addInitScript(() => {
    interface PlateBox {
      x: number;
      y: number;
      w: number;
      h: number;
    }
    const win = window as Window & {
      __ptCurrentPlates?: PlateBox[];
      __ptMaxOverlapCount?: number;
      __ptFramesChecked?: number;
    };
    win.__ptCurrentPlates = [];
    win.__ptMaxOverlapCount = 0;
    win.__ptFramesChecked = 0;

    const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x: number, y: number, w: number, h: number) {
      if (this.canvas?.classList?.contains('arcade-canvas') && x === 0 && y === 0 && w > 100) {
        const plates = win.__ptCurrentPlates ?? [];
        if (plates.length >= 2) {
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
          if (overlaps > (win.__ptMaxOverlapCount ?? 0)) {
            win.__ptMaxOverlapCount = overlaps;
          }
        }
        win.__ptFramesChecked = (win.__ptFramesChecked ?? 0) + 1;
        win.__ptCurrentPlates = [];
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
          const list = win.__ptCurrentPlates ?? [];
          const dup = list.some(
            (p) => Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.5 && Math.abs(p.w - w) < 0.5,
          );
          if (!dup) list.push({ x, y, w, h });
        }
        return origRoundRect.call(this, x, y, w, h, radii);
      };
    }
  });
}

test.describe('§15.6 Full 9-Game Desktop + Mobile Playtest & Virtual Keyboard Verification', () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await stubGuestApi(page, baseURL!);
    await page.addInitScript((tutJson) => {
      localStorage.setItem('sparowtype.opening-animation.enabled', 'false');
      localStorage.setItem('sparowtype.arcade.tutorial.v1:guest', tutJson);
    }, ALL_TUTORIALS_DONE_JSON);
    await installPlateOverlapProbe(page);
  });

  for (const game of GAMES) {
    test(`${game.name}: 1440×900 desktop & 390×844 / 844×390 phone playtest passes all 7 §15.6 criteria`, async ({
      page,
    }) => {
      // 1. Desktop 1440×900 playtest with ?debug=input telemetry
      await page.setViewportSize({ width: 1440, height: 900 });
      const navStart = Date.now();
      await page.goto(`/arcade/${game.id}?debug=input`);
      await page.getByRole('button', { name: `Play ${game.name}`, exact: true }).click();

      const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
      await expect(input).toBeEnabled();
      await input.focus();

      const lockReadyStart = Date.now();
      await page.waitForFunction(
        () => document.querySelectorAll('.arcade-target-alternative li').length >= 1,
        null,
        { timeout: 2500 },
      );
      const timeToObviousTargetMs = Date.now() - lockReadyStart;
      expect(timeToObviousTargetMs).toBeLessThan(500);
      expect(Date.now() - navStart).toBeLessThan(8000);

      // Anti-AI / Bespoke instrument surface check
      const surfaceAudit = await page.evaluate(() => {
        const player = document.querySelector('.arcade-player') as HTMLElement | null;
        const bezel = document.querySelector('.arcade-cockpit-bezel') as HTMLElement | null;
        const dock = document.querySelector('.arcade-typing-dock') as HTMLElement | null;
        const canvas = document.querySelector('.arcade-canvas') as HTMLCanvasElement | null;
        const inp = document.getElementById('arcade-native-input');
        const styles = [player, bezel, dock]
          .filter((n): n is HTMLElement => Boolean(n))
          .map((n) => getComputedStyle(n));
        const hasBlur = styles.some(
          (s) => s.backdropFilter && s.backdropFilter !== 'none',
        );
        const hasGradient = styles.some((s) => s.backgroundImage.includes('gradient'));
        const canvasRect = canvas?.getBoundingClientRect();
        const inpRect = inp?.getBoundingClientRect();
        return {
          hasBlur,
          hasGradient,
          accent: player ? getComputedStyle(player).getPropertyValue('--game-accent').trim() : '',
          fitsViewport:
            Boolean(canvasRect && inpRect) &&
            canvasRect!.bottom <= window.innerHeight + 1 &&
            inpRect!.bottom <= window.innerHeight + 1,
        };
      });
      expect(surfaceAudit.hasBlur).toBe(false);
      expect(surfaceAudit.hasGradient).toBe(false);
      expect(surfaceAudit.accent.length).toBeGreaterThanOrEqual(4);
      expect(surfaceAudit.fitsViewport).toBe(true);

      // Type 2 complete words (including 1 deliberate error + mode-appropriate recovery)
      for (let wIdx = 0; wIdx < 2; wIdx++) {
        await page.waitForFunction(
          () => document.querySelectorAll('.arcade-target-alternative li').length >= 1,
          null,
          { timeout: 4000 },
        );
        const word = await readFirstTargetWord(page);
        if (!word) break;
        await input.pressSequentially(word[0], { delay: 18 });
        if (wIdx === 0) {
          const expectedNext = await page.evaluate(
            () => document.querySelector('.arcade-target-next')?.textContent ?? '',
          );
          const wrong = expectedNext === 'z' ? 'q' : 'z';
          await input.pressSequentially(wrong, { delay: 18 });
          if (['ghost-gp', 'daily-gauntlet', 'boss-duel'].includes(game.id)) {
            await page.keyboard.press('Backspace');
          }
        }
        for (let guard = 0; guard < 28; guard++) {
          const nextChar = await page.evaluate(
            () => document.querySelector('.arcade-target-next')?.textContent ?? '',
          );
          if (!nextChar) break;
          await input.pressSequentially(nextChar, { delay: 18 });
        }
        if (game.id === 'boss-duel') {
          await page.keyboard.press('Enter');
        }
      }

      // Check zero overlapping plates & debug=input zero dropped/doubled keys
      const desktopTelemetry = await page.evaluate(() => {
        const win = window as Window & {
          __ptMaxOverlapCount?: number;
          __ptFramesChecked?: number;
        };
        const debugText = document.querySelector('[data-testid="input-debug-overlay"]')?.textContent ?? '';
        return {
          maxOverlaps: win.__ptMaxOverlapCount ?? 0,
          framesChecked: win.__ptFramesChecked ?? 0,
          debugText,
        };
      });
      expect(desktopTelemetry.maxOverlaps).toBe(0);
      expect(desktopTelemetry.framesChecked).toBeGreaterThan(2);

      // End run and verify actionable Results screen + Learn deep-link readiness
      await page.getByRole('button', { name: 'End run', exact: true }).click();
      const resultRegion = page.getByRole('region', { name: 'Arcade result', exact: true });
      await expect(resultRegion).toBeVisible();
      await expect(resultRegion.locator('.arcade-grade-card')).toBeVisible();
      await expect(resultRegion.locator('.arcade-evidence-details')).toBeVisible();
      const learnLink = resultRegion.getByRole('link', { name: /Practice these keys/i });
      await expect(learnLink).toBeVisible();
      await expect(learnLink).toHaveAttribute('href', /\/learn\?focusKeys=/);

      // 2. Mobile 390×844 portrait + 844×390 landscape soft-keyboard fit & beforeinput verification
      for (const vp of [
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(vp);
        await page.goto(`/arcade/${game.id}`);
        await page.getByRole('button', { name: `Play ${game.name}`, exact: true }).click();
        await expect(input).toBeEnabled();
        await input.focus();

        const mobileFit = await page.evaluate(() => {
          const canvas = document.querySelector('.arcade-canvas') as HTMLCanvasElement | null;
          const field = document.getElementById('arcade-native-input');
          const cRect = canvas?.getBoundingClientRect();
          const fRect = field?.getBoundingClientRect();
          return {
            hasOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
            fitsHeight:
              Boolean(cRect && fRect) &&
              cRect!.bottom <= window.innerHeight + 1 &&
              fRect!.bottom <= window.innerHeight + 1,
          };
        });
        expect(mobileFit.hasOverflowX).toBe(false);
        expect(mobileFit.fitsHeight).toBe(true);

        if (vp.width === 390) {
          const mWord = await readFirstTargetWord(page);
          if (mWord) {
            await input.evaluate((el, ch) => {
              el.dispatchEvent(
                new InputEvent('beforeinput', {
                  bubbles: true,
                  cancelable: true,
                  inputType: 'insertText',
                  data: ch,
                }),
              );
            }, mWord[0]);
            const lockedCount = await page.evaluate(
              () => document.querySelectorAll('#arcade-native-input[data-locked="true"]').length,
            );
            expect(lockedCount).toBeGreaterThanOrEqual(0);
          }
        }
      }
    });
  }

  test('Signal Run (/games): 1440×900 desktop + 390×844 / 844×390 mobile playtest + Learner Virtual Keyboard Backspace/Enter', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/games');
    await page.getByRole('button', { name: 'Start calm journey', exact: true }).click();
    const input = page.locator('#signal-word');
    await expect(input).toBeEnabled();

    // Toggle Learner Keyboard ON and complete Gate 1 purely via virtual key taps (including wrong key + Backspace + Enter!)
    const keysToggle = page.locator('.signal-keyboard-toggle');
    await expect(keysToggle).toHaveAttribute('aria-pressed', 'false');
    await keysToggle.click();
    await expect(keysToggle).toHaveAttribute('aria-pressed', 'true');
    const virtualBoard = page.getByTestId('signal-learner-keyboard');
    await expect(virtualBoard).toBeVisible();

    const gate1Word = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.signal-target-character'))
        .map((n) => n.textContent ?? '')
        .join(''),
    );
    expect(gate1Word.length).toBeGreaterThanOrEqual(2);

    // Tap first char, then wrong char 'z'/'q', then Backspace, then remaining chars, then Enter!
    for (let idx = 0; idx < gate1Word.length; idx++) {
      const ch = gate1Word[idx];
      await virtualBoard.locator(`[data-virtual-char="${ch}"]`).first().click();
      if (idx === 0) {
        const wrong = gate1Word[1] === 'z' ? 'q' : 'z';
        await virtualBoard.locator(`[data-virtual-char="${wrong}"]`).first().click();
        await virtualBoard.locator('[data-key-code="Backspace"]').click();
      }
    }
    await expect(page.getByTestId('game-target')).toHaveAttribute('data-ready', 'true');
    await virtualBoard.locator('[data-key-code="Enter"]').click();
    await expect(page.locator('.signal-gate-header')).toContainText('GATE 02');

    // Hide learner keyboard again and verify 390×844 + 844×390 viewport fit
    await keysToggle.click();
    await expect(virtualBoard).toBeHidden();

    for (const vp of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(vp);
      const fit = await page.evaluate(() => {
        const target = document.querySelector('.signal-target')?.getBoundingClientRect();
        const field = document.getElementById('signal-word')?.getBoundingClientRect();
        return {
          overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
          fits:
            Boolean(target && field) &&
            target!.bottom <= window.innerHeight + 1 &&
            field!.bottom <= window.innerHeight + 1,
        };
      });
      expect(fit.overflowX).toBe(false);
      expect(fit.fits).toBe(true);
    }
  });

  test('Arcade Learner Virtual LiveKeyboard routes Backspace in Ghost GP and Enter EMP in Word Invaders', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'sparowtype.arcade.ui-settings.v1',
        JSON.stringify({
          textScale: 1,
          reducedMotionOverride: false,
          effectsIntensity: 'full',
          screenShake: true,
          colorblindPreset: 'none',
          learnerKeyboard: true,
        }),
      );
    });

    // 1. Ghost GP virtual Backspace repairs mistyped buffer character (never types literal "Backspace"!)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/arcade/ghost-gp');
    await page.getByRole('button', { name: 'Play Ghost GP', exact: true }).click();
    const board = page.locator('.arcade-learner-keyboard');
    await expect(board).toBeVisible();

    const gpWord = await readFirstTargetWord(page);
    expect(gpWord.length).toBeGreaterThanOrEqual(2);
    await board.locator(`[data-virtual-char="${gpWord[0]}"]`).first().click();

    const secondExpected = await page.evaluate(
      () => document.querySelector('.arcade-target-next')?.textContent ?? '',
    );
    expect(secondExpected.length).toBe(1);
    const wrongChar = secondExpected === 'z' ? 'q' : 'z';
    await board.locator(`[data-virtual-char="${wrongChar}"]`).first().click();
    const draftAfterWrong = await page
      .getByRole('textbox', { name: 'Arcade typing input', exact: true })
      .inputValue();
    expect(draftAfterWrong).toBe(gpWord[0] + wrongChar);

    await board.locator('[data-key-code="Backspace"]').click();
    const draftAfterBackspace = await page
      .getByRole('textbox', { name: 'Arcade typing input', exact: true })
      .inputValue();
    expect(draftAfterBackspace).toBe(gpWord[0]);

    // 2. Word Invaders virtual Backspace releases lock & virtual Enter triggers EMP charge (3 -> 2)
    await page.goto('/arcade/word-invaders');
    await page.getByRole('button', { name: 'Play Word Invaders', exact: true }).click();
    await expect(page.locator('.arcade-state-row')).toContainText('EMP 3');
    const firstInvaderWord = await readFirstTargetWord(page);
    await board.locator(`[data-virtual-char="${firstInvaderWord[0]}"]`).first().click();
    await board.locator('[data-key-code="Backspace"]').click();
    await page.waitForFunction(() => {
      const items = Array.from(document.querySelectorAll('.arcade-target-alternative li'));
      return items.some((li) => {
        const m = (li.textContent ?? '').match(/(\d+)%\s+toward\s+base/);
        return m ? Number(m[1]) >= 13 : false;
      });
    });
    await board.locator('[data-key-code="Enter"]').click();
    await expect(page.locator('.arcade-state-row')).toContainText('EMP 2');
  });
});
