/**
 * Per-keystroke game feel for the defense games (Word Invaders, Key Tower).
 *
 * Every correct letter fires one short bolt from the turret to that letter on the
 * locked word plate. When the bolt lands, the letter's glyph "burns away": it lifts
 * off the plate, cools from white-hot through molten to ember, spins slightly and
 * fades. Both effects are cosmetic only: they never change scoring, timing or input.
 *
 * Design rules (see PR template §6–7):
 * - Fixed-size pools, allocated once. No allocation per keystroke.
 * - Additive light only on bolts (shots). Burning glyphs use normal blending.
 * - `reducedMotion` or effects `off` spawns nothing; `low` shortens and thins.
 * - Pure update step driven by the caller's frame delta, so it pauses with the game.
 */
import type { EffectsIntensity } from '../feedback/bus';

export const BOLT_POOL_CAPACITY = 24;
export const BURN_POOL_CAPACITY = 48;
/** Travel time from turret to letter. Short enough to read as instant, long enough to be seen. */
export const BOLT_TRAVEL_MS = 70;
export const BOLT_TRAVEL_MS_LOW = 45;
export const BURN_LIFE_MS = 460;
export const BURN_LIFE_MS_LOW = 260;
/** Streak length behind the bolt head, in CSS pixels. */
export const BOLT_TAIL_PX = 22;
/** Upward lift speed of a burning glyph (px/s) and downward gravity (px/s²). */
export const BURN_LIFT_PX_PER_S = 70;
export const BURN_GRAVITY_PX_PER_S2 = 240;

/** Heat ramp a burning glyph cools through: white-hot -> molten -> ember -> ash. */
export const HEAT_RAMP = ['#FFE9C2', '#FF9A2E', '#FF5A1F', '#5A2A18'] as const;

export interface BoltSlot {
  active: boolean;
  ox: number;
  oy: number;
  tx: number;
  ty: number;
  ageMs: number;
  lifeMs: number;
  glyph: string;
  glyphSizePx: number;
  colorHex: string;
}

export interface BurnSlot {
  active: boolean;
  glyph: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotationRad: number;
  spinRadPerS: number;
  ageMs: number;
  lifeMs: number;
  sizePx: number;
}

export interface FireBoltParams {
  originX: number;
  originY: number;
  targetX: number;
  targetY: number;
  glyph: string;
  glyphSizePx: number;
  colorHex: string;
}

export interface GameFeelConfig {
  reducedMotion?: boolean;
  effectsIntensity?: EffectsIntensity;
  /** Deterministic 0..1 source for spin and drift. Defaults to a small LCG. */
  random?: () => number;
}

function lcg(seed = 0x5eed): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [0, 2, 4].map((offset) => parseInt(clean.slice(offset, offset + 2), 16)) as [number, number, number];
}

/** Colour of a burning glyph at normalized age `t` (0 = just hit, 1 = gone). */
export function heatColorAt(t: number): string {
  const clamped = clamp01(t) * (HEAT_RAMP.length - 1);
  const index = Math.min(HEAT_RAMP.length - 2, Math.floor(clamped));
  const local = clamped - index;
  const from = parseHex(HEAT_RAMP[index]);
  const to = parseHex(HEAT_RAMP[index + 1]);
  const mixed = from.map((channel, i) => Math.round(channel + (to[i] - channel) * local));
  return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Ease-out position along the bolt path; fast launch, gentle arrival. */
export function boltProgress(ageMs: number, lifeMs: number): number {
  const t = clamp01(lifeMs > 0 ? ageMs / lifeMs : 1);
  return 1 - (1 - t) * (1 - t);
}

export class GameFeelLayer {
  readonly bolts: BoltSlot[];
  readonly burns: BurnSlot[];
  reducedMotion: boolean;
  effectsIntensity: EffectsIntensity;
  private readonly random: () => number;
  private boltCursor = 0;
  private burnCursor = 0;
  private _landed = 0;

  constructor(config: GameFeelConfig = {}) {
    this.reducedMotion = Boolean(config.reducedMotion);
    this.effectsIntensity = config.effectsIntensity ?? 'full';
    this.random = config.random ?? lcg();
    this.bolts = Array.from({ length: BOLT_POOL_CAPACITY }, () => ({
      active: false, ox: 0, oy: 0, tx: 0, ty: 0, ageMs: 0, lifeMs: 0, glyph: '', glyphSizePx: 0, colorHex: '#FFFFFF',
    }));
    this.burns = Array.from({ length: BURN_POOL_CAPACITY }, () => ({
      active: false, glyph: '', x: 0, y: 0, vx: 0, vy: 0, rotationRad: 0, spinRadPerS: 0, ageMs: 0, lifeMs: 0, sizePx: 0,
    }));
  }

  /** Whether any motion effect may be spawned under the current settings. */
  get enabled(): boolean {
    return !this.reducedMotion && this.effectsIntensity !== 'off';
  }

  get activeBoltCount(): number {
    let count = 0;
    for (const bolt of this.bolts) if (bolt.active) count++;
    return count;
  }

  get activeBurnCount(): number {
    let count = 0;
    for (const burn of this.burns) if (burn.active) count++;
    return count;
  }

  /** Total bolts that reached their letter since construction or `clear()`. */
  get landedCount(): number {
    return this._landed;
  }

  /** Fire one bolt. Returns false when effects are disabled or the input is not finite. */
  fireBolt(params: FireBoltParams): boolean {
    if (!this.enabled) return false;
    const { originX, originY, targetX, targetY } = params;
    if (![originX, originY, targetX, targetY].every(Number.isFinite)) return false;
    // Round-robin reuse: under a burst the oldest bolt is replaced, never dropped silently mid-flight
    // for a newer one that would then be lost.
    const slot = this.bolts[this.boltCursor];
    this.boltCursor = (this.boltCursor + 1) % this.bolts.length;
    if (slot.active) this.land(slot);
    slot.active = true;
    slot.ox = originX;
    slot.oy = originY;
    slot.tx = targetX;
    slot.ty = targetY;
    slot.ageMs = 0;
    slot.lifeMs = this.effectsIntensity === 'low' ? BOLT_TRAVEL_MS_LOW : BOLT_TRAVEL_MS;
    slot.glyph = params.glyph;
    slot.glyphSizePx = params.glyphSizePx;
    slot.colorHex = params.colorHex;
    return true;
  }

  /** Advance every bolt and burning glyph by `dtMs`. */
  update(dtMs: number): void {
    if (!Number.isFinite(dtMs) || dtMs <= 0) return;
    const dt = Math.min(dtMs, 100);
    const seconds = dt / 1000;
    for (const burn of this.burns) {
      if (!burn.active) continue;
      burn.ageMs += dt;
      if (burn.ageMs >= burn.lifeMs) {
        burn.active = false;
        continue;
      }
      burn.vy += BURN_GRAVITY_PX_PER_S2 * seconds;
      burn.x += burn.vx * seconds;
      burn.y += burn.vy * seconds;
      burn.rotationRad += burn.spinRadPerS * seconds;
    }
    // Bolts land after burns advance, so a glyph that starts burning this tick starts at its letter.
    for (const bolt of this.bolts) {
      if (!bolt.active) continue;
      bolt.ageMs += dt;
      if (bolt.ageMs >= bolt.lifeMs) this.land(bolt);
    }
  }

  /** Remove every effect, e.g. on restart, pause-to-menu or when reduced motion turns on. */
  clear(): void {
    for (const bolt of this.bolts) bolt.active = false;
    for (const burn of this.burns) burn.active = false;
    this._landed = 0;
  }

  /** Draw bolts (additive) and burning glyphs on a Canvas2D context already in CSS-pixel space. */
  draw(ctx: CanvasRenderingContext2D, fontFamily = '"JetBrains Mono Variable", monospace'): void {
    if (this.activeBoltCount > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const thin = this.effectsIntensity === 'low';
      for (const bolt of this.bolts) {
        if (!bolt.active) continue;
        const head = boltProgress(bolt.ageMs, bolt.lifeMs);
        const dx = bolt.tx - bolt.ox;
        const dy = bolt.ty - bolt.oy;
        const length = Math.hypot(dx, dy) || 1;
        const hx = bolt.ox + dx * head;
        const hy = bolt.oy + dy * head;
        const tail = Math.min(BOLT_TAIL_PX, length * head);
        const tx = hx - (dx / length) * tail;
        const ty = hy - (dy / length) * tail;
        ctx.strokeStyle = bolt.colorHex;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = thin ? 3 : 5;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
        ctx.strokeStyle = HEAT_RAMP[0];
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = thin ? 1.2 : 1.8;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (this.activeBurnCount > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const burn of this.burns) {
        if (!burn.active) continue;
        const t = burn.ageMs / burn.lifeMs;
        const scale = 1 - 0.35 * t;
        ctx.save();
        ctx.translate(burn.x, burn.y);
        ctx.rotate(burn.rotationRad);
        ctx.globalAlpha = clamp01(1 - t * t);
        ctx.fillStyle = heatColorAt(t);
        ctx.font = `600 ${Math.max(6, burn.sizePx * scale).toFixed(1)}px ${fontFamily}`;
        ctx.fillText(burn.glyph, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /**
   * Burn a letter off its plate without a bolt: games without a turret (racing, rhythm,
   * snake, lava, duel) still see each typed letter peel away. Returns false when disabled.
   */
  burnLetter(params: { x: number; y: number; glyph: string; glyphSizePx: number }): boolean {
    if (!this.enabled || !params.glyph.trim() || !Number.isFinite(params.x) || !Number.isFinite(params.y)) return false;
    this.spawnBurn(params.x, params.y, params.glyph, params.glyphSizePx, 0);
    return true;
  }

  private land(bolt: BoltSlot): void {
    bolt.active = false;
    this._landed++;
    if (!bolt.glyph.trim() || !this.enabled) return;
    this.spawnBurn(bolt.tx, bolt.ty, bolt.glyph, bolt.glyphSizePx, bolt.tx - bolt.ox);
  }

  /** `directionX` > 0 drifts right, < 0 left, 0 picks a side at random. */
  private spawnBurn(x: number, y: number, glyph: string, sizePx: number, directionX: number): void {
    const slot = this.burns[this.burnCursor];
    this.burnCursor = (this.burnCursor + 1) % this.burns.length;
    const r1 = this.random();
    const r2 = this.random();
    // Drift away from the incoming shot direction, so letters peel off the far side.
    const side = directionX === 0 ? (r1 < 0.5 ? -1 : 1) : Math.sign(directionX);
    slot.active = true;
    slot.glyph = glyph;
    slot.x = x;
    slot.y = y;
    slot.vx = side * (14 + r1 * 22);
    slot.vy = -BURN_LIFT_PX_PER_S * (0.8 + r2 * 0.4);
    slot.rotationRad = 0;
    slot.spinRadPerS = side * (1.6 + r2 * 2.2);
    slot.ageMs = 0;
    slot.lifeMs = this.effectsIntensity === 'low' ? BURN_LIFE_MS_LOW : BURN_LIFE_MS;
    slot.sizePx = sizePx;
  }
}

/** Tracks the locked word between frames so each newly typed letter fires exactly one bolt. */
export interface LockedWordGeometry {
  id: number;
  word: string;
  typed: number;
  /** Left edge of the first glyph cell, CSS px. */
  startX: number;
  centerY: number;
  advance: number;
  /** Letters already destroyed before this lock (resumed progress); they are never re-fired. */
  savedTyped?: number;
}

export class LetterShotTracker {
  private last: LockedWordGeometry | null = null;

  /**
   * Report the locked word as drawn this frame (or `null` when nothing is locked).
   * Returns the letters that became typed since the previous frame, in order.
   * When the previously locked word disappears and `completed` is true (it was destroyed),
   * its remaining letters are returned too, so the final keystroke still gets its shot.
   */
  observe(current: LockedWordGeometry | null, completed: boolean): Array<{ glyph: string; x: number; y: number }> {
    const shots: Array<{ glyph: string; x: number; y: number }> = [];
    const previous = this.last;
    if (current && previous && previous.id === current.id) {
      for (let k = previous.typed; k < current.typed; k++) shots.push(this.letterAt(current, k));
    } else {
      if (previous && completed && (!current || current.id !== previous.id)) {
        for (let k = previous.typed; k < previous.word.length; k++) shots.push(this.letterAt(previous, k));
      }
      if (current) for (let k = current.savedTyped ?? 0; k < current.typed; k++) shots.push(this.letterAt(current, k));
    }
    this.last = current ? { ...current } : null;
    return shots;
  }

  reset(): void {
    this.last = null;
  }

  private letterAt(geometry: LockedWordGeometry, index: number) {
    return {
      glyph: geometry.word[index] ?? '',
      x: geometry.startX + (index + 0.5) * geometry.advance,
      y: geometry.centerY,
    };
  }
}
