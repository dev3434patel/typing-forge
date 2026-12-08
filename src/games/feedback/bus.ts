import { ArcadeAudio } from '../engine/audio';
import { SeededRandom } from '../engine/random';
import { SEMANTIC_PALETTES } from '../theme/tokens';
import { FlashLimiter, globalFlashLimiter, type FlashDecision } from './flash-limiter';

/**
 * §7 — Central GameFeedbackBus ("Juice" & Event-Tied Multisensory Feedback)
 *
 * - Ties every visual, audio, and camera/time response to one of the 10 canonical gameplay events.
 * - Preallocated zero-GC particle pool (`capacity >= 256`, additive blending) + score pop pool (~600 ms)
 *   + static reduced-motion marker pool.
 * - Trauma-based world-only shake (`shake = trauma^2`), capped strictly at <= 8 px translation and <= 0.6 deg
 *   rotation, NEVER applied to HUD or word labels.
 * - Hit-stop: 40–60 ms ONLY for destroyed words >= 8 letters, 80 ms on boss phase telegraph.
 * - Non-removable `FlashLimiter` integration and strict `reducedMotion` compliance (shake=0, hitStop=0, particles=0).
 */

export const FEEDBACK_EVENT_KINDS = [
  'correct-key',
  'wrong-key',
  'stray-key',
  'lock-on',
  'word-destroyed',
  'combo-milestone',
  'damage-taken',
  'wave-clear',
  'boss-phase',
  'personal-best',
] as const;

export type FeedbackEventKind = (typeof FEEDBACK_EVENT_KINDS)[number];

export type EffectsIntensity = 'off' | 'low' | 'full';

export const MIN_PARTICLE_POOL_CAPACITY = 256;
export const SCORE_POP_POOL_CAPACITY = 32;
export const STATIC_MARKER_POOL_CAPACITY = 32;
/** Expanding kill rings drawn under the particles (motion-allowed only). */
export const SHOCKWAVE_POOL_CAPACITY = 16;
export const SHOCKWAVE_DURATION_MS = 320;

export interface ShockwaveSlot {
  active: boolean;
  x: number;
  y: number;
  maxRadiusPx: number;
  ageMs: number;
  lifeMs: number;
  colorHex: string;
}

export const MAX_WORLD_SHAKE_PX = 8;
export const MAX_WORLD_SHAKE_DEG = 0.6;
export const SCORE_POP_DURATION_MS = 600;
export const DAMAGE_VIGNETTE_DURATION_MS = 250;
export const DAMAGE_VIGNETTE_MAX_OPACITY = 0.35;
export const WAVE_CLEAR_INTERSTITIAL_MS = 1200;
export const BOSS_TELEGRAPH_DEFAULT_MS = 1000;
export const BOSS_HIT_STOP_MS = 80;

export type FeedbackEvent =
  | {
      readonly kind: 'correct-key';
      readonly t: number;
      readonly streak: number;
      readonly x?: number;
      readonly y?: number;
      readonly targetId?: number;
    }
  | {
      readonly kind: 'wrong-key';
      readonly t: number;
      readonly x?: number;
      readonly y?: number;
      readonly targetId?: number;
    }
  | {
      readonly kind: 'stray-key';
      readonly t: number;
      readonly x?: number;
      readonly y?: number;
    }
  | {
      readonly kind: 'lock-on';
      readonly t: number;
      readonly targetId: number;
      readonly x?: number;
      readonly y?: number;
    }
  | {
      readonly kind: 'word-destroyed';
      readonly t: number;
      readonly x: number;
      readonly y: number;
      readonly wordLength: number;
      readonly scoreDelta: number;
      readonly colorHex?: string;
    }
  | {
      readonly kind: 'combo-milestone';
      readonly t: number;
      readonly combo: number;
    }
  | {
      readonly kind: 'damage-taken';
      readonly t: number;
      readonly amount?: number;
    }
  | {
      readonly kind: 'wave-clear';
      readonly t: number;
      readonly wave: number;
    }
  | {
      readonly kind: 'boss-phase';
      readonly t: number;
      readonly phase: number;
      readonly cueText?: string;
      readonly telegraphDurationMs?: number;
    }
  | {
      readonly kind: 'personal-best';
      readonly t: number;
      readonly newBest: number;
      readonly isResultsScreen: boolean;
    };

export interface AdditiveParticleSlot {
  active: boolean;
  additive: true;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageMs: number;
  lifeMs: number;
  sizePx: number;
  colorHex: string;
}

export interface ScorePopSlot {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  scoreDelta: number;
  ageMs: number;
  lifeMs: number;
}

export interface StaticBurstMarkerSlot {
  active: boolean;
  x: number;
  y: number;
  ageMs: number;
  lifeMs: number;
}

export interface LayerShakeTransform {
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  rotationRad: number;
}

/** Frozen identity transform proving HUD and word labels are never shaken (§7). */
export const IDENTITY_LAYER_TRANSFORM: Readonly<LayerShakeTransform> = Object.freeze({
  offsetX: 0,
  offsetY: 0,
  rotationDeg: 0,
  rotationRad: 0,
});

export interface FeedbackBusConfig {
  reducedMotion?: boolean;
  effectsIntensity?: EffectsIntensity;
  screenShakeEnabled?: boolean;
  particleCapacity?: number;
  traumaDecayPerSecond?: number;
  seed?: string | number;
  audio?: ArcadeAudio | null;
  flashLimiter?: FlashLimiter;
}

export type FeedbackSubscriber = (event: FeedbackEvent) => void;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class GameFeedbackBus {
  readonly particles: readonly AdditiveParticleSlot[];
  readonly scorePops: readonly ScorePopSlot[];
  readonly staticMarkers: readonly StaticBurstMarkerSlot[];
  readonly shockwaves: readonly ShockwaveSlot[];
  readonly flashLimiter: FlashLimiter;
  private shockwaveCursor = 0;

  /** World-only camera transform updated in place (zero allocation). */
  readonly worldTransform: LayerShakeTransform = {
    offsetX: 0,
    offsetY: 0,
    rotationDeg: 0,
    rotationRad: 0,
  };

  /** HUD & word label transforms remain strictly zero at all times (§7). */
  readonly hudTransform: Readonly<LayerShakeTransform> = IDENTITY_LAYER_TRANSFORM;
  readonly wordLabelTransform: Readonly<LayerShakeTransform> = IDENTITY_LAYER_TRANSFORM;

  private _reducedMotion: boolean;
  private _effectsIntensity: EffectsIntensity;
  private _screenShakeEnabled: boolean;
  private _audio: ArcadeAudio | null;
  private readonly rng: SeededRandom;
  private readonly traumaDecayPerSecond: number;
  private readonly subscribers = new Set<FeedbackSubscriber>();

  private particleCursor = 0;
  private scorePopCursor = 0;
  private staticMarkerCursor = 0;

  private _activeParticleCount = 0;
  private _activeScorePopCount = 0;
  private _trauma = 0;
  private _hitStopRemainingMs = 0;
  private _simClockMs = 0;

  // Event-driven transient states for HUD/world rendering
  private _beamRemainingMs = 0;
  private _targetRecoilPx = 0;
  private _targetRecoilRemainingMs = 0;
  private _dockNudgePx = 0;
  private _dockNudgeRemainingMs = 0;
  private _cannonSparkRemainingMs = 0;
  private _reticleScale = 1;
  private _reticleSnapRemainingMs = 0;
  private _comboChamberPulseMs = 0;
  private _lastComboMilestone = 0;
  private _damageVignetteRemainingMs = 0;
  private _damageVignetteArea = 0;
  private _damageVignetteOpacity = 0;
  private _staticDamageBorderRemainingMs = 0;
  private _waveInterstitialRemainingMs = 0;
  private _bossTelegraphRemainingMs = 0;
  private _bossCueText = '';
  private _personalBestCelebrated = false;
  private _lastFlashDecision: FlashDecision | null = null;

  // Peak telemetry for Gate 4 stress verification
  private _peakShakeTranslationPx = 0;
  private _peakShakeRotationDeg = 0;
  private _peakRedFlashArea = 0;

  constructor(config: FeedbackBusConfig = {}) {
    const cap = Math.max(MIN_PARTICLE_POOL_CAPACITY, Math.floor(config.particleCapacity ?? MIN_PARTICLE_POOL_CAPACITY));
    this.particles = Array.from({ length: cap }, () => ({
      active: false,
      additive: true as const,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      ageMs: 0,
      lifeMs: 420,
      sizePx: 2.5,
      colorHex: '#FFFFFF',
    }));

    this.scorePops = Array.from({ length: SCORE_POP_POOL_CAPACITY }, () => ({
      active: false,
      x: 0,
      y: 0,
      vy: 0,
      scoreDelta: 0,
      ageMs: 0,
      lifeMs: SCORE_POP_DURATION_MS,
    }));

    this.shockwaves = Array.from({ length: SHOCKWAVE_POOL_CAPACITY }, () => ({
      active: false,
      x: 0,
      y: 0,
      maxRadiusPx: 0,
      ageMs: 0,
      lifeMs: SHOCKWAVE_DURATION_MS,
      colorHex: '#FFFFFF',
    }));

    this.staticMarkers = Array.from({ length: STATIC_MARKER_POOL_CAPACITY }, () => ({
      active: false,
      x: 0,
      y: 0,
      ageMs: 0,
      lifeMs: 240,
    }));

    this._reducedMotion = Boolean(config.reducedMotion);
    this._effectsIntensity = config.effectsIntensity ?? 'full';
    this._screenShakeEnabled = config.screenShakeEnabled ?? true;
    this._audio = config.audio ?? null;
    this.flashLimiter = config.flashLimiter ?? globalFlashLimiter;
    this.rng = new SeededRandom(config.seed ?? 'sparow-feedback-bus');
    this.traumaDecayPerSecond = Math.max(0.4, config.traumaDecayPerSecond ?? 1.6);
  }

  get reducedMotion(): boolean {
    return this._reducedMotion;
  }

  set reducedMotion(value: boolean) {
    this._reducedMotion = value;
    if (value) {
      this.clearMotionStates();
    }
  }

  get effectsIntensity(): EffectsIntensity {
    return this._effectsIntensity;
  }

  set effectsIntensity(value: EffectsIntensity) {
    this._effectsIntensity = value;
    if (value === 'off') {
      this.clearMotionStates();
    }
  }

  get screenShakeEnabled(): boolean {
    return this._screenShakeEnabled;
  }

  set screenShakeEnabled(value: boolean) {
    this._screenShakeEnabled = value;
    if (!value) {
      this._trauma = 0;
      this.zeroWorldTransform();
    }
  }

  setAudio(audio: ArcadeAudio | null): void {
    this._audio = audio;
  }

  get trauma(): number {
    return this._trauma;
  }

  /** §7: `shake = trauma^2`. */
  get shakeFactor(): number {
    if (this._reducedMotion || this._effectsIntensity === 'off' || !this._screenShakeEnabled) {
      return 0;
    }
    const intensityScale = this._effectsIntensity === 'low' ? 0.5 : 1;
    return this._trauma * this._trauma * intensityScale;
  }

  get activeParticleCount(): number {
    return this._activeParticleCount;
  }

  get activeScorePopCount(): number {
    return this._activeScorePopCount;
  }

  get hitStopRemainingMs(): number {
    return this._hitStopRemainingMs;
  }

  get targetRecoilPx(): number {
    return this._targetRecoilPx;
  }

  get dockNudgePx(): number {
    return this._dockNudgePx;
  }

  get reticleScale(): number {
    return this._reticleScale;
  }

  get damageVignetteOpacity(): number {
    return this._damageVignetteRemainingMs > 0
      ? this._damageVignetteOpacity * (this._damageVignetteRemainingMs / DAMAGE_VIGNETTE_DURATION_MS)
      : 0;
  }

  get damageVignetteArea(): number {
    return this._damageVignetteRemainingMs > 0 ? this._damageVignetteArea : 0;
  }

  get staticDamageBorderActive(): boolean {
    return this._staticDamageBorderRemainingMs > 0;
  }

  get waveInterstitialRemainingMs(): number {
    return this._waveInterstitialRemainingMs;
  }

  get bossTelegraphRemainingMs(): number {
    return this._bossTelegraphRemainingMs;
  }

  get bossCueText(): string {
    return this._bossCueText;
  }

  get personalBestCelebrated(): boolean {
    return this._personalBestCelebrated;
  }

  get lastComboMilestone(): number {
    return this._lastComboMilestone;
  }

  get lastFlashDecision(): FlashDecision | null {
    return this._lastFlashDecision;
  }

  get peakShakeTranslationPx(): number {
    return this._peakShakeTranslationPx;
  }

  get peakShakeRotationDeg(): number {
    return this._peakShakeRotationDeg;
  }

  get peakRedFlashArea(): number {
    return this._peakRedFlashArea;
  }

  subscribe(listener: FeedbackSubscriber): () => void {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  }

  private zeroWorldTransform(): void {
    this.worldTransform.offsetX = 0;
    this.worldTransform.offsetY = 0;
    this.worldTransform.rotationDeg = 0;
    this.worldTransform.rotationRad = 0;
  }

  private clearMotionStates(): void {
    this._trauma = 0;
    this._hitStopRemainingMs = 0;
    this._beamRemainingMs = 0;
    this._targetRecoilPx = 0;
    this._targetRecoilRemainingMs = 0;
    this._dockNudgePx = 0;
    this._dockNudgeRemainingMs = 0;
    this._cannonSparkRemainingMs = 0;
    this._reticleScale = 1;
    this._reticleSnapRemainingMs = 0;
    this.zeroWorldTransform();
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
    }
    this._activeParticleCount = 0;
    for (let i = 0; i < this.shockwaves.length; i++) {
      this.shockwaves[i].active = false;
    }
    for (let i = 0; i < this.scorePops.length; i++) {
      this.scorePops[i].vy = 0;
    }
  }

  private addTrauma(amount: number): void {
    if (this._reducedMotion || this._effectsIntensity === 'off' || !this._screenShakeEnabled) {
      return;
    }
    this._trauma = clamp(this._trauma + Math.max(0, amount), 0, 1);
    this.updateWorldTransformFromTrauma();
  }

  private updateWorldTransformFromTrauma(): void {
    const shake = this.shakeFactor;
    if (shake <= 1e-6) {
      this.zeroWorldTransform();
      return;
    }

    // Smooth deterministic multi-frequency tremor bounded strictly to [-1, 1].
    const phase = this._simClockMs * 0.045;
    const nx = Math.sin(phase * 1.7) * 0.65 + Math.cos(phase * 2.9) * 0.35;
    const ny = Math.cos(phase * 1.9) * 0.65 + Math.sin(phase * 3.1) * 0.35;
    const nr = Math.sin(phase * 2.3) * 0.7 + Math.cos(phase * 1.3) * 0.3;

    let ox = clamp(shake * MAX_WORLD_SHAKE_PX * nx, -MAX_WORLD_SHAKE_PX, MAX_WORLD_SHAKE_PX);
    let oy = clamp(shake * MAX_WORLD_SHAKE_PX * ny, -MAX_WORLD_SHAKE_PX, MAX_WORLD_SHAKE_PX);
    const radial = Math.hypot(ox, oy);
    if (radial > MAX_WORLD_SHAKE_PX) {
      const scale = MAX_WORLD_SHAKE_PX / radial;
      ox *= scale;
      oy *= scale;
    }

    const rotDeg = clamp(shake * MAX_WORLD_SHAKE_DEG * nr, -MAX_WORLD_SHAKE_DEG, MAX_WORLD_SHAKE_DEG);

    this.worldTransform.offsetX = ox;
    this.worldTransform.offsetY = oy;
    this.worldTransform.rotationDeg = rotDeg;
    this.worldTransform.rotationRad = (rotDeg * Math.PI) / 180;

    const transMag = Math.hypot(ox, oy);
    if (transMag > this._peakShakeTranslationPx) {
      this._peakShakeTranslationPx = transMag;
    }
    const absRot = Math.abs(rotDeg);
    if (absRot > this._peakShakeRotationDeg) {
      this._peakShakeRotationDeg = absRot;
    }
  }

  private spawnExplosionParticles(x: number, y: number, wordLength: number, colorHex: string): void {
    if (this._reducedMotion || this._effectsIntensity === 'off') {
      return;
    }
    // §7: 12–24 pooled additive particles in 'full' mode (scaled down in 'low' mode).
    const baseCount = clamp(10 + Math.floor(wordLength * 1.5), 12, 24);
    const targetCount = this._effectsIntensity === 'low' ? Math.max(6, Math.floor(baseCount * 0.5)) : baseCount;
    const cap = this.particles.length;

    let spawned = 0;
    for (let step = 0; step < cap && spawned < targetCount; step++) {
      const idx = (this.particleCursor + step) % cap;
      const slot = this.particles[idx];
      if (!slot.active) {
        this._activeParticleCount++;
      }
      const angle = this.rng.next() * Math.PI * 2;
      const speed = 45 + this.rng.next() * 140;
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.vx = Math.cos(angle) * speed;
      slot.vy = Math.sin(angle) * speed;
      slot.ageMs = 0;
      slot.lifeMs = 280 + this.rng.next() * 260;
      slot.sizePx = 1.8 + this.rng.next() * 2.2;
      slot.colorHex = colorHex;
      spawned++;
      this.particleCursor = (idx + 1) % cap;
    }
  }

  private spawnShockwave(x: number, y: number, wordLength: number, colorHex: string): void {
    const slot = this.shockwaves[this.shockwaveCursor % SHOCKWAVE_POOL_CAPACITY];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % SHOCKWAVE_POOL_CAPACITY;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.maxRadiusPx = clamp(22 + wordLength * 4, 26, 64) * (this._effectsIntensity === 'low' ? 0.7 : 1);
    slot.ageMs = 0;
    slot.lifeMs = SHOCKWAVE_DURATION_MS;
    slot.colorHex = colorHex;
  }

  private spawnScorePop(x: number, y: number, scoreDelta: number): void {
    if (scoreDelta <= 0) return;
    const slot = this.scorePops[this.scorePopCursor % SCORE_POP_POOL_CAPACITY];
    this.scorePopCursor = (this.scorePopCursor + 1) % SCORE_POP_POOL_CAPACITY;
    if (!slot.active) {
      this._activeScorePopCount++;
    }
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vy = this._reducedMotion || this._effectsIntensity === 'off' ? 0 : -36;
    slot.scoreDelta = scoreDelta;
    slot.ageMs = 0;
    slot.lifeMs = SCORE_POP_DURATION_MS;
  }

  private spawnStaticMarker(x: number, y: number): void {
    const slot = this.staticMarkers[this.staticMarkerCursor % STATIC_MARKER_POOL_CAPACITY];
    this.staticMarkerCursor = (this.staticMarkerCursor + 1) % STATIC_MARKER_POOL_CAPACITY;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.ageMs = 0;
    slot.lifeMs = 240;
  }

  /** Dispatch one of the 10 canonical §7 gameplay feedback events. */
  emit(event: FeedbackEvent): void {
    if (Number.isFinite(event.t) && event.t > this._simClockMs) {
      this._simClockMs = event.t;
    }
    if (this._audio && Number.isFinite(event.t)) {
      this._audio.setReferenceTimeSec(event.t / 1000);
    }

    const motionAllowed = !this._reducedMotion && this._effectsIntensity !== 'off';
    const intensityScale = this._effectsIntensity === 'low' ? 0.5 : 1;

    switch (event.kind) {
      case 'correct-key': {
        // Never shake camera per keystroke (§7).
        if (motionAllowed) {
          this._beamRemainingMs = 60;
          this._targetRecoilPx = 2.5 * intensityScale;
          this._targetRecoilRemainingMs = 60;
        }
        this._audio?.playKeyTick(event.streak);
        break;
      }

      case 'wrong-key': {
        if (motionAllowed) {
          this._cannonSparkRemainingMs = 120;
          this._dockNudgePx = 4 * intensityScale;
          this._dockNudgeRemainingMs = 120;
        }
        this._audio?.playWrongThunk(false);
        break;
      }

      case 'stray-key': {
        if (motionAllowed) {
          this._cannonSparkRemainingMs = 90;
        }
        this._audio?.playWrongThunk(true);
        break;
      }

      case 'lock-on': {
        if (motionAllowed) {
          this._reticleScale = 1.08;
          this._reticleSnapRemainingMs = 120;
        } else {
          this._reticleScale = 1;
          this._reticleSnapRemainingMs = 0;
        }
        this._audio?.playLockClick();
        break;
      }

      case 'word-destroyed': {
        const wl = Math.max(1, event.wordLength);
        this.spawnScorePop(event.x, event.y, event.scoreDelta);

        if (this._reducedMotion) {
          this.spawnStaticMarker(event.x, event.y);
        } else if (this._effectsIntensity !== 'off') {
          this.spawnExplosionParticles(event.x, event.y, wl, event.colorHex ?? '#FFFFFF');
          this.spawnShockwave(event.x, event.y, wl, event.colorHex ?? '#FFFFFF');
          // §7: Trauma 0.1–0.2 scaled by word length.
          const traumaDelta = clamp(0.1 + (wl - 3) * 0.014, 0.1, 0.2);
          this.addTrauma(traumaDelta);

          // §7: Hit-stop 40–60 ms ONLY for words >= 8 letters.
          if (wl >= 8) {
            const rawStop = clamp(40 + (wl - 8) * 4, 40, 60) * intensityScale;
            this._hitStopRemainingMs = Math.max(this._hitStopRemainingMs, rawStop);
          }
        }

        this._audio?.playWordExplosion(wl);
        break;
      }

      case 'combo-milestone': {
        this._lastComboMilestone = event.combo;
        if (motionAllowed) {
          this._comboChamberPulseMs = 220;
        }
        this._audio?.playComboChime(event.combo);
        break;
      }

      case 'damage-taken': {
        if (this._reducedMotion) {
          // §7: Static border for 1 s, zero shake, zero flash.
          this._staticDamageBorderRemainingMs = 1000;
        } else {
          // §7: Edge vignette in error hue, opacity <= 0.35, 250 ms, red flash clamped <= 10% by FlashLimiter.
          const decision = this.flashLimiter.requestFlash({
            timestampMs: this._simClockMs,
            areaFraction: 0.24,
            opacity: DAMAGE_VIGNETTE_MAX_OPACITY,
            luminanceDelta: 0.3,
            isRed: true,
            colorHex: SEMANTIC_PALETTES.none.error.hex,
          });
          this._lastFlashDecision = decision;
          if (decision.approved && this._effectsIntensity !== 'off') {
            this._damageVignetteRemainingMs = DAMAGE_VIGNETTE_DURATION_MS;
            this._damageVignetteArea = decision.effectiveArea;
            this._damageVignetteOpacity = Math.min(DAMAGE_VIGNETTE_MAX_OPACITY, decision.effectiveOpacity);
            if (decision.effectiveArea > this._peakRedFlashArea) {
              this._peakRedFlashArea = decision.effectiveArea;
            }
          }
          if (this._effectsIntensity !== 'off') {
            this.addTrauma(0.4);
          }
        }
        this._audio?.playDamageImpact();
        break;
      }

      case 'wave-clear': {
        this._waveInterstitialRemainingMs = WAVE_CLEAR_INTERSTITIAL_MS;
        if (motionAllowed) {
          this._lastFlashDecision = this.flashLimiter.requestFlash({
            timestampMs: this._simClockMs,
            areaFraction: 0.22,
            opacity: 0.18,
            luminanceDelta: 0.18,
            isRed: false,
          });
        }
        this._audio?.playWaveSting();
        break;
      }

      case 'boss-phase': {
        const telegraphMs = Math.max(200, event.telegraphDurationMs ?? BOSS_TELEGRAPH_DEFAULT_MS);
        this._bossTelegraphRemainingMs = telegraphMs;
        this._bossCueText = event.cueText ?? `PHASE ${event.phase}`;

        if (motionAllowed) {
          this._hitStopRemainingMs = Math.max(this._hitStopRemainingMs, BOSS_HIT_STOP_MS * intensityScale);
          this._lastFlashDecision = this.flashLimiter.requestFlash({
            timestampMs: this._simClockMs,
            areaFraction: 0.2,
            opacity: 0.2,
            luminanceDelta: 0.2,
            isRed: false,
          });
        }
        this._audio?.playBossWarning(telegraphMs);
        break;
      }

      case 'personal-best': {
        // §7: Distinct, earned celebration on results ONLY (never mid-run).
        if (!event.isResultsScreen) {
          break;
        }
        this._personalBestCelebrated = true;
        this._audio?.playPersonalBestSting();
        break;
      }
    }

    if (this.subscribers.size > 0) {
      for (const listener of this.subscribers) {
        listener(event);
      }
    }
  }

  /**
   * Advance feedback timers, particles, score pops, hit-stop, and trauma decay by `dtMs`.
   * Returns `worldStepDtMs` (`0` or residual `dtMs` during active hit-stop) so callers can pause
   * world entity motion during hit-stop without ever dropping buffered keystrokes.
   */
  step(dtMs: number): number {
    if (!Number.isFinite(dtMs) || dtMs <= 0) return 0;
    this._simClockMs += dtMs;

    // 1. Hit-stop freeze window
    let worldStepDtMs = dtMs;
    if (this._hitStopRemainingMs > 0) {
      if (dtMs <= this._hitStopRemainingMs) {
        this._hitStopRemainingMs -= dtMs;
        worldStepDtMs = 0;
      } else {
        worldStepDtMs = dtMs - this._hitStopRemainingMs;
        this._hitStopRemainingMs = 0;
      }
    }

    // 2. Trauma decay & world-only shake update
    if (this._trauma > 0) {
      this._trauma = Math.max(0, this._trauma - this.traumaDecayPerSecond * (dtMs / 1000));
      this.updateWorldTransformFromTrauma();
    } else if (this.worldTransform.offsetX !== 0 || this.worldTransform.offsetY !== 0 || this.worldTransform.rotationDeg !== 0) {
      this.zeroWorldTransform();
    }

    // 3. Transient timers
    this._beamRemainingMs = Math.max(0, this._beamRemainingMs - dtMs);

    if (this._targetRecoilRemainingMs > 0) {
      this._targetRecoilRemainingMs = Math.max(0, this._targetRecoilRemainingMs - dtMs);
      if (this._targetRecoilRemainingMs === 0) this._targetRecoilPx = 0;
    }

    if (this._dockNudgeRemainingMs > 0) {
      this._dockNudgeRemainingMs = Math.max(0, this._dockNudgeRemainingMs - dtMs);
      if (this._dockNudgeRemainingMs === 0) {
        this._dockNudgePx = 0;
      } else {
        const amp = this._effectsIntensity === 'low' ? 2 : 4;
        this._dockNudgePx = Math.sin(this._simClockMs * 0.08) * amp * (this._dockNudgeRemainingMs / 120);
      }
    }

    this._cannonSparkRemainingMs = Math.max(0, this._cannonSparkRemainingMs - dtMs);

    if (this._reticleSnapRemainingMs > 0) {
      this._reticleSnapRemainingMs = Math.max(0, this._reticleSnapRemainingMs - dtMs);
      this._reticleScale = 1 + 0.08 * (this._reticleSnapRemainingMs / 120);
    } else {
      this._reticleScale = 1;
    }

    this._comboChamberPulseMs = Math.max(0, this._comboChamberPulseMs - dtMs);
    this._damageVignetteRemainingMs = Math.max(0, this._damageVignetteRemainingMs - dtMs);
    this._staticDamageBorderRemainingMs = Math.max(0, this._staticDamageBorderRemainingMs - dtMs);
    this._waveInterstitialRemainingMs = Math.max(0, this._waveInterstitialRemainingMs - dtMs);
    this._bossTelegraphRemainingMs = Math.max(0, this._bossTelegraphRemainingMs - dtMs);

    // 4. Pooled additive particles (in-place update, zero allocation)
    if (this._activeParticleCount > 0) {
      let alive = 0;
      const dtSec = dtMs / 1000;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        if (!p.active) continue;
        p.ageMs += dtMs;
        if (p.ageMs >= p.lifeMs) {
          p.active = false;
        } else {
          p.x += p.vx * dtSec;
          p.y += p.vy * dtSec;
          p.vx *= 0.96;
          p.vy *= 0.96;
          alive++;
        }
      }
      this._activeParticleCount = alive;
    }

    // 5. Pooled score pops (~600 ms)
    if (this._activeScorePopCount > 0) {
      let alivePops = 0;
      const dtSec = dtMs / 1000;
      for (let i = 0; i < this.scorePops.length; i++) {
        const pop = this.scorePops[i];
        if (!pop.active) continue;
        pop.ageMs += dtMs;
        if (pop.ageMs >= pop.lifeMs) {
          pop.active = false;
        } else {
          pop.y += pop.vy * dtSec;
          alivePops++;
        }
      }
      this._activeScorePopCount = alivePops;
    }

    // 5b. Kill shockwave rings
    for (let i = 0; i < this.shockwaves.length; i++) {
      const ring = this.shockwaves[i];
      if (!ring.active) continue;
      ring.ageMs += dtMs;
      if (ring.ageMs >= ring.lifeMs) ring.active = false;
    }

    // 6. Static reduced-motion markers
    for (let i = 0; i < this.staticMarkers.length; i++) {
      const m = this.staticMarkers[i];
      if (!m.active) continue;
      m.ageMs += dtMs;
      if (m.ageMs >= m.lifeMs) {
        m.active = false;
      }
    }

    return worldStepDtMs;
  }

  /** Apply world-only camera shake to a Canvas2D context around `(centerX, centerY)`. */
  applyWorldShakeToContext(
    ctx: Pick<CanvasRenderingContext2D, 'translate' | 'rotate'>,
    centerX: number,
    centerY: number,
  ): void {
    const { offsetX, offsetY, rotationRad } = this.worldTransform;
    if (offsetX === 0 && offsetY === 0 && rotationRad === 0) return;
    ctx.translate(centerX + offsetX, centerY + offsetY);
    if (rotationRad !== 0) {
      ctx.rotate(rotationRad);
    }
    ctx.translate(-centerX, -centerY);
  }

  reset(): void {
    this.clearMotionStates();
    this._damageVignetteRemainingMs = 0;
    this._damageVignetteArea = 0;
    this._damageVignetteOpacity = 0;
    this._staticDamageBorderRemainingMs = 0;
    this._waveInterstitialRemainingMs = 0;
    this._bossTelegraphRemainingMs = 0;
    this._bossCueText = '';
    this._personalBestCelebrated = false;
    this._lastComboMilestone = 0;
    this._lastFlashDecision = null;
    this._peakShakeTranslationPx = 0;
    this._peakShakeRotationDeg = 0;
    this._peakRedFlashArea = 0;
    for (let i = 0; i < this.scorePops.length; i++) this.scorePops[i].active = false;
    this._activeScorePopCount = 0;
    for (let i = 0; i < this.staticMarkers.length; i++) this.staticMarkers[i].active = false;
    for (let i = 0; i < this.shockwaves.length; i++) this.shockwaves[i].active = false;
  }
}
