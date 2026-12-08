import { expect, test } from '@playwright/test';
import { GAMES } from '../src/games/modes/catalog';
import { phpApiBase } from './php-api-fixture';

test.describe.configure({ mode: 'serial' });
test.use({
  viewport: { width: 1440, height: 900 },
  serviceWorkers: 'block',
});

const ALL_TUTORIALS_DONE_JSON = JSON.stringify(
  Object.fromEntries(GAMES.map((g) => [g.id, true])),
);

interface PerfTelemetryReport {
  readonly gameId: string;
  readonly viewport: { width: number; height: number };
  readonly durationMeasuredMs: number;
  readonly warmupMs: number;
  readonly keystrokesDispatched: number;
  readonly wordsCompleted: number;
  readonly frameTimeMs: {
    readonly sampleFrames: number;
    readonly mean: number;
    readonly p50: number;
    readonly p95: number;
    readonly p99: number;
    readonly max: number;
  };
  readonly longTasksOver50ms: number;
  readonly jsHeap: {
    readonly supported: boolean;
    readonly afterWarmupBytes: number | null;
    readonly endBytes: number | null;
    readonly deltaBytes: number | null;
  };
  readonly flashLimiter: {
    readonly alwaysActiveBadgePresent: boolean;
    readonly canvasFlashEvents: number;
    readonly maxFlashesPerSecond: number;
    readonly maxRedAreaFraction: number;
    readonly busApprovedCount: number | null;
    readonly busBlockedCount: number | null;
  };
  readonly audio: {
    readonly compressorConnected: boolean;
    readonly analyserConnected: boolean;
    readonly peakAmplitude: number;
    readonly clipSamplesOver1: number;
  };
}

test.beforeEach(async ({ page, baseURL, browserName }) => {
  test.skip(
    browserName !== 'chromium',
    'Gate 4 & Gate 11 telemetry uses Chromium PerformanceObserver longtask and performance.memory APIs.',
  );

  const api = phpApiBase(baseURL!);
  await page.route(`${api.href}**`, (route) =>
    route.fulfill({ json: { user: null, csrfToken: 'arcade-perf-fixture' } }),
  );

  await page.addInitScript((tutJson) => {
    localStorage.setItem('sparowtype.opening-animation.enabled', 'false');
    localStorage.setItem('sparowtype.arcade.tutorial.v1:guest', tutJson);
    localStorage.setItem(
      'sparowtype.arcade.audio.v1',
      JSON.stringify({
        muted: false,
        volume: 0.85,
        masterVolume: 0.85,
        musicVolume: 0.6,
        sfxVolume: 0.9,
      }),
    );

    interface PerfProbeState {
      compressorCount: number;
      analysers: AnalyserNode[];
      sampleBuf: Float32Array;
      peakAmplitude: number;
      clipSamplesOver1: number;
      recordingActive: boolean;
      longTaskCount: number;
      flashTimestamps: Float64Array;
      flashCount: number;
      lastFrameHadVignette: boolean;
      maxRedAreaFraction: number;
    }

    const probe: PerfProbeState = {
      compressorCount: 0,
      analysers: [],
      sampleBuf: new Float32Array(2048),
      peakAmplitude: 0,
      clipSamplesOver1: 0,
      recordingActive: false,
      longTaskCount: 0,
      flashTimestamps: new Float64Array(1024),
      flashCount: 0,
      lastFrameHadVignette: false,
      maxRedAreaFraction: 0,
    };

    (window as unknown as { __arcadePerfProbe: PerfProbeState }).__arcadePerfProbe = probe;

    // 1. Long-task observer (> 50 ms tasks during active recording window)
    if (
      typeof PerformanceObserver !== 'undefined' &&
      PerformanceObserver.supportedEntryTypes?.includes('longtask')
    ) {
      const obs = new PerformanceObserver((list) => {
        if (!probe.recordingActive) return;
        const entries = list.getEntries();
        for (let i = 0; i < entries.length; i++) {
          if (entries[i].duration > 50) {
            probe.longTaskCount++;
          }
        }
      });
      obs.observe({ type: 'longtask' });
    }

    // 2. Web Audio compressor & destination waveform peak/clip instrumentation
    if (typeof BaseAudioContext !== 'undefined') {
      const origCreateComp = BaseAudioContext.prototype.createDynamicsCompressor;
      BaseAudioContext.prototype.createDynamicsCompressor = function () {
        probe.compressorCount++;
        return origCreateComp.call(this);
      };

      const origConnect = AudioNode.prototype.connect as (
        destinationNode: AudioNode,
        output?: number,
        input?: number,
      ) => AudioNode;

      AudioNode.prototype.connect = function (
        this: AudioNode,
        dest: AudioNode | AudioParam,
        output?: number,
        input?: number,
      ): AudioNode | void {
        if (dest instanceof AudioNode) {
          const res = origConnect.call(this, dest, output, input);
          if (dest === this.context.destination) {
            try {
              const analyser = this.context.createAnalyser();
              analyser.fftSize = 2048;
              origConnect.call(this, analyser);
              probe.analysers.push(analyser);
            } catch {
              // Ignore duplicate analyser attach errors
            }
          }
          return res;
        }
        return (origConnect as unknown as (d: AudioParam, o?: number) => void).call(
          this,
          dest,
          output,
        );
      } as typeof AudioNode.prototype.connect;
    }

    // 3. Canvas perimeter vignette / flash onset detector (zero per-frame heap allocation)
    let sawVignetteInCurrentFrame = false;
    const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (
      x: number,
      y: number,
      w: number,
      h: number,
    ) {
      if (this.canvas?.classList?.contains('arcade-canvas') && x === 0 && y === 0 && w > 100) {
        if (probe.recordingActive && sawVignetteInCurrentFrame && !probe.lastFrameHadVignette) {
          if (probe.flashCount < probe.flashTimestamps.length) {
            probe.flashTimestamps[probe.flashCount] = performance.now();
          }
          probe.flashCount++;
        }
        probe.lastFrameHadVignette = sawVignetteInCurrentFrame;
        sawVignetteInCurrentFrame = false;
      }
      return origFillRect.call(this, x, y, w, h);
    };

    const origStrokeRect = CanvasRenderingContext2D.prototype.strokeRect;
    CanvasRenderingContext2D.prototype.strokeRect = function (
      x: number,
      y: number,
      w: number,
      h: number,
    ) {
      if (
        this.canvas?.classList?.contains('arcade-canvas') &&
        probe.recordingActive &&
        x <= 12 &&
        y <= 12 &&
        w > this.canvas.clientWidth * 0.85
      ) {
        sawVignetteInCurrentFrame = true;
        const cw = Math.max(1, this.canvas.clientWidth);
        const ch = Math.max(1, this.canvas.clientHeight);
        const lw = Math.max(1, this.lineWidth);
        const perimeterArea = Math.min(1, (2 * lw * (cw + ch)) / (cw * ch));
        if (perimeterArea > probe.maxRedAreaFraction) {
          probe.maxRedAreaFraction = perimeterArea;
        }
      }
      return origStrokeRect.call(this, x, y, w, h);
    };
  }, ALL_TUTORIALS_DONE_JSON);
});

test('Gate 4 & Gate 11: Word Invaders 60s @ 150 WPM peak-pressure telemetry + Rhythm Typing 15s telemetry', async ({
  page,
}, info) => {
  test.setTimeout(180_000);

  async function runTelemetryWindow(params: {
    gameId: 'word-invaders' | 'rhythm-typing';
    gameName: string;
    warmupMs: number;
    measureMs: number;
    keyIntervalMs: number;
  }): Promise<PerfTelemetryReport> {
    await page.goto(`/arcade/${params.gameId}`);
    await page.getByRole('combobox', { name: 'Arcade difficulty', exact: true }).selectOption('hard');
    await page.getByRole('combobox', { name: 'Arcade run variant', exact: true }).selectOption('endless');
    await page.getByRole('combobox', { name: 'Arcade run mode', exact: true }).selectOption('practice');
    await page.getByRole('button', { name: `Play ${params.gameName}`, exact: true }).click();

    const input = page.getByRole('textbox', { name: 'Arcade typing input', exact: true });
    await expect(input).toBeEnabled();
    await input.focus();

    // Verify non-removable Flash Limiter badge exists in settings DOM
    const alwaysActiveBadgePresent =
      (await page.locator('.arcade-flash-guard-badge').count()) >= 1;

    const report = await page.evaluate(
      async ({ gameId, warmupMs, measureMs, keyIntervalMs, badgePresent }) => {
        interface PerfProbeState {
          compressorCount: number;
          analysers: AnalyserNode[];
          sampleBuf: Float32Array;
          peakAmplitude: number;
          clipSamplesOver1: number;
          recordingActive: boolean;
          longTaskCount: number;
          flashTimestamps: Float64Array;
          flashCount: number;
          lastFrameHadVignette: boolean;
          maxRedAreaFraction: number;
        }
        const probe = (window as unknown as { __arcadePerfProbe: PerfProbeState })
          .__arcadePerfProbe;

        let flashMod: {
          globalFlashLimiter?: {
            approvedCount: number;
            blockedCount: number;
            resetForRun: () => void;
            getAuditSnapshot: () => Array<{
              timestampMs: number;
              effectiveArea: number;
              isRed: boolean;
            }>;
          };
        } | null = null;
        try {
          const dynamicImport = new Function('specifier', 'return import(specifier)') as (
            s: string,
          ) => Promise<typeof flashMod>;
          flashMod = await dynamicImport('/src/games/feedback/flash-limiter.ts');
          flashMod?.globalFlashLimiter?.resetForRun();
        } catch {
          flashMod = null;
        }

        const textarea = document.getElementById('arcade-native-input') as HTMLTextAreaElement;
        textarea.focus({ preventScroll: true });

        const codeForChar = (ch: string): string => {
          const upper = ch.toUpperCase();
          if (upper >= 'A' && upper <= 'Z') return `Key${upper}`;
          return 'Digit3';
        };

        let keystrokesDispatched = 0;
        const dispatchChar = (ch: string) => {
          const code = codeForChar(ch);
          textarea.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: ch,
              code,
              bubbles: true,
              cancelable: true,
            }),
          );
          textarea.dispatchEvent(
            new KeyboardEvent('keyup', {
              key: ch,
              code,
              bubbles: true,
              cancelable: true,
            }),
          );
          keystrokesDispatched++;
        };

        const pickNextTargetChar = (): string | null => {
          const lockedNext = document.querySelector('.arcade-target-next')?.textContent ?? '';
          if (lockedNext.length > 0) return lockedNext[0];
          const items = document.querySelectorAll('.arcade-target-alternative li');
          for (let i = 0; i < items.length; i++) {
            const raw = (items[i].textContent ?? '').split(' · ')[0]?.trim() ?? '';
            if (raw.length > 0 && !raw.includes('—') && !raw.includes('·')) {
              return raw[0];
            }
          }
          return null;
        };

        // Drive continuous 150 WPM (80 ms IKI = 12.5 keys/sec) input stream
        const typingTimer = window.setInterval(() => {
          // Inject 1 wrong/stray key every 28th keystroke so error SFX & sparks also exercise the bus
          if (keystrokesDispatched > 0 && keystrokesDispatched % 28 === 0) {
            dispatchChar('#');
            return;
          }
          const ch = pickNextTargetChar();
          if (ch) {
            dispatchChar(ch);
          } else {
            // Keep 150 WPM cadence active between wave spawns to stress SFX compressor & stray sparks
            dispatchChar('x');
          }
        }, keyIntervalMs);

        // Warm-up phase (stabilize JIT, GlyphAtlas, AudioContext, and pools before heap baseline)
        await new Promise<void>((resolve) => window.setTimeout(resolve, warmupMs));

        const perfMem = performance as Performance & {
          memory?: { usedJSHeapSize: number };
        };
        const heapAfterWarmup = perfMem.memory ? perfMem.memory.usedJSHeapSize : null;

        // Pre-allocate typed buffer for rAF deltas (up to ~9,000 frames @ 144 Hz over 60s)
        const frameDeltas = new Float64Array(12_000);
        let frameCount = 0;

        probe.peakAmplitude = 0;
        probe.clipSamplesOver1 = 0;
        probe.longTaskCount = 0;
        probe.flashCount = 0;
        probe.maxRedAreaFraction = 0;
        probe.recordingActive = true;

        const windowStartMs = await new Promise<number>((resolve) => {
          let startTs = 0;
          let prevTs = 0;
          const onFrame = (now: number) => {
            if (startTs === 0) {
              startTs = now;
              prevTs = now;
              requestAnimationFrame(onFrame);
              return;
            }
            const dt = now - prevTs;
            prevTs = now;
            if (frameCount < frameDeltas.length) {
              frameDeltas[frameCount] = dt;
              frameCount++;
            }

            // Sample live Web Audio output waveform for peak & clipping
            for (let a = 0; a < probe.analysers.length; a++) {
              probe.analysers[a].getFloatTimeDomainData(probe.sampleBuf);
              for (let s = 0; s < probe.sampleBuf.length; s++) {
                const abs = Math.abs(probe.sampleBuf[s]);
                if (abs > probe.peakAmplitude) probe.peakAmplitude = abs;
                if (abs > 1.0001) probe.clipSamplesOver1++;
              }
            }

            if (now - startTs >= measureMs) {
              resolve(now - startTs);
            } else {
              requestAnimationFrame(onFrame);
            }
          };
          requestAnimationFrame(onFrame);
        });

        probe.recordingActive = false;
        window.clearInterval(typingTimer);

        const heapEnd = perfMem.memory ? perfMem.memory.usedJSHeapSize : null;

        // Compute percentiles on a copy after recording completes
        const recorded = Array.from(frameDeltas.subarray(0, frameCount)).sort((a, b) => a - b);
        const pct = (q: number) => {
          if (recorded.length === 0) return 0;
          const idx = Math.min(recorded.length - 1, Math.floor(q * (recorded.length - 1)));
          return Math.round(recorded[idx] * 1000) / 1000;
        };
        const mean =
          recorded.length > 0
            ? Math.round((recorded.reduce((s, v) => s + v, 0) / recorded.length) * 1000) / 1000
            : 0;
        const max =
          recorded.length > 0 ? Math.round(recorded[recorded.length - 1] * 1000) / 1000 : 0;

        // Compute max flashes in any rolling 1,000 ms window from both canvas and bus audit
        const computeMaxPerSec = (times: readonly number[]) => {
          let maxInWin = 0;
          let left = 0;
          for (let right = 0; right < times.length; right++) {
            while (times[right] - times[left] > 1000) left++;
            const span = right - left + 1;
            if (span > maxInWin) maxInWin = span;
          }
          return maxInWin;
        };

        const canvasTimes = Array.from(
          probe.flashTimestamps.subarray(0, Math.min(probe.flashCount, probe.flashTimestamps.length)),
        );
        const busAudit = flashMod?.globalFlashLimiter?.getAuditSnapshot() ?? null;
        const busTimes = busAudit ? busAudit.map((e) => e.timestampMs) : [];
        const maxFlashesPerSecond = Math.max(
          computeMaxPerSec(canvasTimes),
          computeMaxPerSec(busTimes),
        );
        const busMaxRed = busAudit
          ? busAudit.reduce((m, e) => (e.isRed && e.effectiveArea > m ? e.effectiveArea : m), 0)
          : 0;

        const wordsText =
          Array.from(document.querySelectorAll('.arcade-metrics > div'))
            .find((div) => div.querySelector('dt')?.textContent?.trim() === 'Words')
            ?.querySelector('dd')?.textContent ?? '0';

        return {
          gameId,
          viewport: { width: window.innerWidth, height: window.innerHeight },
          durationMeasuredMs: Math.round(windowStartMs),
          warmupMs,
          keystrokesDispatched,
          wordsCompleted: Number.parseInt(wordsText.replace(/[^0-9]/g, ''), 10) || 0,
          frameTimeMs: {
            sampleFrames: frameCount,
            mean,
            p50: pct(0.5),
            p95: pct(0.95),
            p99: pct(0.99),
            max,
          },
          longTasksOver50ms: probe.longTaskCount,
          jsHeap: {
            supported: heapAfterWarmup !== null && heapEnd !== null,
            afterWarmupBytes: heapAfterWarmup,
            endBytes: heapEnd,
            deltaBytes:
              heapAfterWarmup !== null && heapEnd !== null ? heapEnd - heapAfterWarmup : null,
          },
          flashLimiter: {
            alwaysActiveBadgePresent: badgePresent,
            canvasFlashEvents: probe.flashCount,
            maxFlashesPerSecond,
            maxRedAreaFraction:
              Math.round(Math.max(probe.maxRedAreaFraction, busMaxRed) * 10_000) / 10_000,
            busApprovedCount: flashMod?.globalFlashLimiter?.approvedCount ?? null,
            busBlockedCount: flashMod?.globalFlashLimiter?.blockedCount ?? null,
          },
          audio: {
            compressorConnected: probe.compressorCount > 0,
            analyserConnected: probe.analysers.length > 0,
            peakAmplitude: Math.round(probe.peakAmplitude * 10_000) / 10_000,
            clipSamplesOver1: probe.clipSamplesOver1,
          },
        } satisfies PerfTelemetryReport;
      },
      {
        gameId: params.gameId,
        warmupMs: params.warmupMs,
        measureMs: params.measureMs,
        keyIntervalMs: params.keyIntervalMs,
        badgePresent: alwaysActiveBadgePresent,
      },
    );

    return report;
  }

  // 1. Word Invaders — 60s real rAF window @ 150 WPM (80 ms IKI) peak pressure
  const wordInvadersReport = await runTelemetryWindow({
    gameId: 'word-invaders',
    gameName: 'Word Invaders',
    warmupMs: 2500,
    measureMs: 60_000,
    keyIntervalMs: 80,
  });

  // 2. Rhythm Typing — 15s real rAF window @ 150 WPM with AudioContext beat scheduling
  const rhythmTypingReport = await runTelemetryWindow({
    gameId: 'rhythm-typing',
    gameName: 'Rhythm Typing',
    warmupMs: 1500,
    measureMs: 15_000,
    keyIntervalMs: 80,
  });

  const combinedPayload = {
    recordedAt: new Date().toISOString(),
    wordInvaders60s: wordInvadersReport,
    rhythmTyping15s: rhythmTypingReport,
  };

  // Emit exact structured JSON to stdout for Gate 4 & Gate 11 verification logs
  console.log('ARCADE_PERF_TELEMETRY_JSON_START');
  console.log(JSON.stringify(combinedPayload, null, 2));
  console.log('ARCADE_PERF_TELEMETRY_JSON_END');

  await info.attach('arcade-perf-telemetry', {
    contentType: 'application/json',
    body: JSON.stringify(combinedPayload, null, 2),
  });

  // Gate 4 & Gate 11 assertions — Word Invaders (60s)
  expect(wordInvadersReport.frameTimeMs.sampleFrames).toBeGreaterThan(1800);
  expect(wordInvadersReport.frameTimeMs.p95).toBeLessThanOrEqual(33.4);
  expect(wordInvadersReport.longTasksOver50ms).toBe(0);
  expect(wordInvadersReport.flashLimiter.alwaysActiveBadgePresent).toBe(true);
  expect(wordInvadersReport.flashLimiter.maxFlashesPerSecond).toBeLessThanOrEqual(2);
  expect(wordInvadersReport.flashLimiter.maxRedAreaFraction).toBeLessThanOrEqual(0.1);
  expect(wordInvadersReport.audio.compressorConnected).toBe(true);
  expect(wordInvadersReport.audio.peakAmplitude).toBeLessThanOrEqual(1.0);
  expect(wordInvadersReport.audio.clipSamplesOver1).toBe(0);
  if (wordInvadersReport.jsHeap.supported && wordInvadersReport.jsHeap.deltaBytes !== null) {
    // Bounded heap growth across 60s of 150 WPM gameplay (no unbounded per-frame leak)
    expect(wordInvadersReport.jsHeap.deltaBytes).toBeLessThan(24 * 1024 * 1024);
  }

  // Gate 11 assertions — Rhythm Typing (15s)
  expect(rhythmTypingReport.frameTimeMs.sampleFrames).toBeGreaterThan(450);
  expect(rhythmTypingReport.frameTimeMs.p95).toBeLessThanOrEqual(33.4);
  expect(rhythmTypingReport.longTasksOver50ms).toBe(0);
  expect(rhythmTypingReport.flashLimiter.maxFlashesPerSecond).toBeLessThanOrEqual(2);
  expect(rhythmTypingReport.audio.compressorConnected).toBe(true);
  expect(rhythmTypingReport.audio.peakAmplitude).toBeLessThanOrEqual(1.0);
  expect(rhythmTypingReport.audio.clipSamplesOver1).toBe(0);
});
