import { GameAudio } from './audio';
import { Effects } from './fx';
import { RunStats } from './metrics';
import { createRng, type Rng } from './random';
import type { GameContext, GameId, SkillGame } from '../games/types';
import { createGame } from '../catalog';

export interface RunnerOptions {
  id: GameId;
  variant: string;
  seed: string | number;
  focus: readonly string[];
  best: GameContext['best'];
  reduced: boolean;
  demo?: boolean;
  /** Frames per second cap; previews run at 30. */
  fps?: number;
  audio?: GameAudio;
}

const MAX_STEP_S = 0.05;
const MAX_CATCH_UP_S = 1;

/** Owns the canvas, the game instance and the animation loop. */
export class GameRunner {
  game: SkillGame;
  stats = new RunStats();
  fx: Effects;
  audio: GameAudio;
  rng: Rng;
  running = false;
  private isPaused = true;
  private pausedAt: number | null = null;
  private pausedTotal = 0;
  private frame = 0;
  private last = 0;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private observer: ResizeObserver | null = null;
  private demoTimer = 0;
  /** A paused scene does not change, so it is drawn once and then left alone. */
  private stale = true;
  private ctx: CanvasRenderingContext2D | null;

  constructor(private canvas: HTMLCanvasElement, private options: RunnerOptions) {
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.rng = createRng(options.seed);
    this.fx = new Effects(createRng(`${options.seed}:fx`), options.reduced);
    this.audio = options.audio ?? new GameAudio();
    this.measure();
    this.game = this.makeGame();
    this.observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { this.measure(); this.game.resize(this.width, this.height); this.draw(); });
    this.observer?.observe(canvas);
  }

  private makeGame(): SkillGame {
    return createGame(this.options.id, {
      width: this.width, height: this.height, rng: this.rng, fx: this.fx, audio: this.audio,
      stats: this.stats, focus: this.options.focus, variant: this.options.variant,
      reduced: this.options.reduced, demo: this.options.demo ?? false, best: this.options.best,
    });
  }

  private measure(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(240, Math.round(rect.width));
    this.height = Math.max(200, Math.round(rect.height));
    this.dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = Math.round(this.width * this.dpr);
    const h = Math.round(this.height * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }

  get paused(): boolean { return this.isPaused; }

  /** Pausing stops the game clock, so time spent paused never counts toward WPM or duration. */
  set paused(value: boolean) {
    if (value === this.isPaused) return;
    const now = performance.now();
    if (value) this.pausedAt = now;
    else if (this.pausedAt !== null) { this.pausedTotal += now - this.pausedAt; this.pausedAt = null; }
    this.isPaused = value;
    this.stale = true;
  }

  /** Converts a performance.now() style timestamp to game time, which excludes paused spans. */
  clock(time: number = performance.now()): number {
    const pausedNow = this.pausedAt !== null && time > this.pausedAt ? time - this.pausedAt : 0;
    return time - this.pausedTotal - pausedNow;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const tick = (time: number) => {
      if (!this.running) return;
      this.frame = requestAnimationFrame(tick);
      const minStep = 1000 / (this.options.fps ?? 120);
      if (time - this.last < minStep - 1) return;
      // Game time must follow real time even when frames are slow (busy or
      // low-power devices, software rendering): catch up in small fixed steps
      // instead of dropping time, so a 30-second round lasts 30 seconds.
      // Gaps over a second (sleep, hidden tab) are not replayed.
      let remaining = Math.min(MAX_CATCH_UP_S, Math.max(0, (time - this.last) / 1000));
      this.last = time;
      if (!this.paused) {
        const end = this.clock(time);
        while (remaining > 1e-6) {
          const dt = Math.min(MAX_STEP_S, remaining);
          remaining -= dt;
          const now = end - remaining * 1000;
          this.game.update(dt, now);
          if (this.options.demo) this.demo(dt, now);
        }
      } else if (!this.stale) return;
      this.draw();
    };
    this.frame = requestAnimationFrame(tick);
  }

  private demo(dt: number, time: number): void {
    this.demoTimer -= dt;
    if (this.demoTimer > 0) return;
    this.demoTimer = 0.14 + this.rng() * 0.16;
    const key = this.game.demoKey();
    if (key) this.game.type(key, time);
    if (this.game.over) this.restart();
  }

  draw(): void {
    this.stale = false;
    if (!this.ctx) return;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.game.render(this.ctx);
  }

  restart(seed?: string | number, best?: GameContext['best']): void {
    if (seed !== undefined) this.options.seed = seed;
    if (best !== undefined) this.options.best = best;
    this.rng = createRng(this.options.seed);
    this.stats = new RunStats();
    this.fx = new Effects(createRng(`${this.options.seed}:fx`), this.options.reduced);
    this.measure();
    this.game = this.makeGame();
    this.draw();
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  destroy(): void {
    this.stop();
    this.observer?.disconnect();
  }
}
