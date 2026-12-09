import {
  GAME_THEME_TOKENS,
  NEUTRAL_SWATCHES,
  SEMANTIC_PALETTES,
  compositeHexOver,
  wcagContrastRatio,
  type ArcadeThemeGameId,
  type ColorblindPreset,
} from './tokens';

/**
 * §6.3 & §14 — DPR-Capped Pre-Rasterized Monospace Glyph Atlas & Zero-GC Label Layout
 *
 * - Caps devicePixelRatio at <= 2 so high-DPR displays stay crisp without blowing fillrate.
 * - Pre-rasterizes glyphs across the 4 letter states (`typed`, `next`, `remaining`, `error-on-next`)
 *   so browser Canvas2D renders identical monospace glyphs via `drawImage` with zero per-frame
 *   string slicing or heap allocations.
 * - `resolveLabelCollisions` runs a deterministic priority-sorted nudge pass (vertical nudge <= 24 px
 *   primary pass + deterministic de-overlap fallback for extreme stacked clusters) backed by
 *   preallocated typed arrays.
 */

export const MAX_ATLAS_DPR = 2;
export const BASE_LABEL_FONT_PX = 20;
export const MIN_MOBILE_LABEL_FONT_PX = 16;
export const MAX_VERTICAL_NUDGE_PX = 24;
export const MAX_ERROR_LETTER_NUDGE_PX = 2;
export const LABEL_FONT_FAMILY = '"JetBrains Mono Game", "JetBrains Mono Variable", "JetBrains Mono", monospace';

let gameFontEpoch = 0;
let gameFontSubscribed = false;

/**
 * Monotonic epoch incremented once self-hosted game monospace fonts settle,
 * allowing `GlyphAtlas` caches to rebuild cleanly if frame 1 ran before font load.
 */
export function getGameFontEpoch(): number {
  if (!gameFontSubscribed && typeof document !== 'undefined' && document.fonts) {
    gameFontSubscribed = true;
    const bump = () => {
      gameFontEpoch += 1;
    };
    if (typeof document.fonts.load === 'function') {
      void document.fonts.load('600 20px "JetBrains Mono Game"').then(bump, () => undefined);
    }
    if (document.fonts.ready) {
      void document.fonts.ready.then(bump, () => undefined);
    }
  }
  return gameFontEpoch;
}

export type LetterVisualState = 'typed' | 'next' | 'remaining' | 'error-on-next';

export const LETTER_STATES: readonly LetterVisualState[] = [
  'typed',
  'next',
  'remaining',
  'error-on-next',
] as const;

const STATE_ROW_INDEX: Readonly<Record<LetterVisualState, number>> = {
  remaining: 0,
  next: 1,
  typed: 2,
  'error-on-next': 3,
};

/** Pre-baked ASCII + common Latin/typographic glyphs used in SparowType packs. */
const PREBAKED_CHARS =
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~' +
  '·’‘”—–áéíóúÁÉÍÓÚàèìòùâêîôûäëïöüñçß';

export function clampAtlasDpr(devicePixelRatio: number): number {
  if (!Number.isFinite(devicePixelRatio) || devicePixelRatio <= 0) return 1;
  return Math.min(MAX_ATLAS_DPR, Math.max(1, devicePixelRatio));
}

/**
 * §6.3: Base 20 px at 1280×720 (play area ~380–720 px), scaling with play-area height,
 * never below 16 px CSS on mobile or compact viewports.
 */
export function computeLabelFontSizePx(
  playAreaHeightPx: number,
  options: { textScale?: number; mobile?: boolean; referenceHeightPx?: number } = {},
): number {
  const refHeight = options.referenceHeightPx ?? 400;
  const textScale = Math.max(0.9, Math.min(1.5, options.textScale ?? 1));
  const raw = BASE_LABEL_FONT_PX * (Math.max(160, playAreaHeightPx) / refHeight) * textScale;
  const minPx = options.mobile ? MIN_MOBILE_LABEL_FONT_PX : MIN_MOBILE_LABEL_FONT_PX;
  const maxPx = Math.round(30 * textScale);
  return Math.max(minPx, Math.min(maxPx, Math.round(raw)));
}

export interface AtlasCanvasLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): AtlasRasterContextLike | null;
}

export interface AtlasRasterContextLike {
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  fillStyle: string | CanvasGradient | CanvasPattern;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
}

export interface LabelDrawContextLike {
  save(): void;
  restore(): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  rect(x: number, y: number, w: number, h: number): void;
  roundRect?(x: number, y: number, w: number, h: number, radii?: number | number[]): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
  fillText(text: string, x: number, y: number): void;
  drawImage?(
    image: unknown,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void;
  globalAlpha: number;
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  font?: string;
  textAlign?: CanvasTextAlign;
  textBaseline?: CanvasTextBaseline;
}

export interface GlyphAtlasColors {
  readonly typedHex: string;
  readonly nextHex: string;
  readonly remainingHex: string;
  readonly errorHex: string;
}

export interface GlyphAtlasOptions {
  readonly fontSizePx?: number;
  readonly dpr?: number;
  readonly fontFamily?: string;
  readonly colors?: Partial<GlyphAtlasColors>;
  readonly createSurface?: (width: number, height: number) => AtlasCanvasLike | null;
}

function defaultCreateSurface(width: number, height: number): AtlasCanvasLike | null {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const surface = new OffscreenCanvas(width, height) as unknown as AtlasCanvasLike;
      if (surface.getContext('2d')) return surface;
    } catch {
      // Fall through to HTMLCanvasElement or headless layout mode.
    }
  }
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    try {
      const el = document.createElement('canvas');
      el.width = width;
      el.height = height;
      const ctx = el.getContext('2d');
      if (ctx) return el as unknown as AtlasCanvasLike;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Pre-rasterized Canvas2D monospace glyph sheet.
 * Maps BMP code points (0..65535) via a direct `Int16Array` index table -> zero Map/object allocation per glyph!
 */
export class GlyphAtlas {
  readonly fontSizePx: number;
  readonly dpr: number;
  readonly fontFamily: string;
  readonly colors: GlyphAtlasColors;
  readonly cellWidthCss: number;
  readonly cellHeightCss: number;
  readonly cellWidthDevice: number;
  readonly cellHeightDevice: number;
  readonly glyphAdvanceCss: number;
  readonly columns: number;
  readonly maxGlyphSlots: number;
  readonly surface: AtlasCanvasLike | null;
  readonly rasterized: boolean;

  /** Direct BMP codePoint -> slot index (-1 if not in sheet). Zero allocation lookup. */
  private readonly bmpLookup = new Int16Array(65536);
  private readonly rasterCtx: AtlasRasterContextLike | null;
  private slotCount = 0;

  constructor(options: GlyphAtlasOptions = {}) {
    this.fontSizePx = Math.max(MIN_MOBILE_LABEL_FONT_PX, Math.round(options.fontSizePx ?? BASE_LABEL_FONT_PX));
    this.dpr = clampAtlasDpr(options.dpr ?? (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));
    this.fontFamily = options.fontFamily ?? LABEL_FONT_FAMILY;
    this.colors = {
      typedHex: options.colors?.typedHex ?? GAME_THEME_TOKENS['word-invaders'].accentHex,
      nextHex: options.colors?.nextHex ?? '#FFFFFF',
      remainingHex: options.colors?.remainingHex ?? NEUTRAL_SWATCHES.step4.hex,
      errorHex: options.colors?.errorHex ?? SEMANTIC_PALETTES.none.error.hex,
    };

    this.bmpLookup.fill(-1);

    // Monospace advance ~0.60 * fontSizePx; padded cell avoids edge bleed at DPR <= 2.
    const estimatedAdvance = Math.ceil(this.fontSizePx * 0.62);
    this.glyphAdvanceCss = estimatedAdvance;
    this.cellWidthCss = estimatedAdvance + 4;
    this.cellHeightCss = Math.ceil(this.fontSizePx * 1.45);
    this.cellWidthDevice = Math.ceil(this.cellWidthCss * this.dpr);
    this.cellHeightDevice = Math.ceil(this.cellHeightCss * this.dpr);

    this.columns = 32;
    this.maxGlyphSlots = 192; // 6 rows of 32 glyphs * 4 state bands
    const rowsPerBand = Math.ceil(this.maxGlyphSlots / this.columns);
    const totalPixelWidth = this.columns * this.cellWidthDevice;
    const totalPixelHeight = rowsPerBand * 4 * this.cellHeightDevice;

    const factory = options.createSurface ?? defaultCreateSurface;
    this.surface = factory(totalPixelWidth, totalPixelHeight);
    this.rasterCtx = this.surface ? this.surface.getContext('2d') : null;
    this.rasterized = this.rasterCtx !== null;

    if (this.rasterCtx) {
      this.rasterCtx.clearRect(0, 0, totalPixelWidth, totalPixelHeight);
      this.rasterCtx.font = `500 ${this.fontSizePx * this.dpr}px ${this.fontFamily}`;
      this.rasterCtx.textAlign = 'center';
      this.rasterCtx.textBaseline = 'middle';
      const measured = this.rasterCtx.measureText('M').width / this.dpr;
      if (Number.isFinite(measured) && measured > 4) {
        (this as { glyphAdvanceCss: number }).glyphAdvanceCss = Math.ceil(measured);
      }
    }

    for (let i = 0; i < PREBAKED_CHARS.length; i++) {
      const code = PREBAKED_CHARS.charCodeAt(i);
      this.ensureCodePointSlot(code);
    }
  }

  get bakedGlyphCount(): number {
    return this.slotCount;
  }

  private stateColor(state: LetterVisualState): string {
    switch (state) {
      case 'typed':
        return this.colors.typedHex;
      case 'next':
        return this.colors.nextHex;
      case 'remaining':
        return this.colors.remainingHex;
      case 'error-on-next':
        return this.colors.errorHex;
    }
  }

  /** Returns slot index [0, maxGlyphSlots) or -1 if outside BMP / capacity full. */
  ensureCodePointSlot(codePoint: number): number {
    if (codePoint < 0 || codePoint >= 65536) return -1;
    const existing = this.bmpLookup[codePoint];
    if (existing >= 0) return existing;
    if (this.slotCount >= this.maxGlyphSlots) return -1;

    const slot = this.slotCount++;
    this.bmpLookup[codePoint] = slot;

    if (this.rasterCtx) {
      const ch = String.fromCharCode(codePoint);
      const col = slot % this.columns;
      const bandRow = (slot / this.columns) | 0;
      const rowsPerBand = Math.ceil(this.maxGlyphSlots / this.columns);
      this.rasterCtx.font = `500 ${this.fontSizePx * this.dpr}px ${this.fontFamily}`;
      this.rasterCtx.textAlign = 'center';
      this.rasterCtx.textBaseline = 'middle';

      for (let s = 0; s < LETTER_STATES.length; s++) {
        const state = LETTER_STATES[s];
        const row = s * rowsPerBand + bandRow;
        const cx = col * this.cellWidthDevice + this.cellWidthDevice * 0.5;
        const cy = row * this.cellHeightDevice + this.cellHeightDevice * 0.52;
        this.rasterCtx.fillStyle = this.stateColor(state);
        this.rasterCtx.fillText(ch, cx, cy);
      }
    }
    return slot;
  }

  /** Compute source pixel coordinates in the atlas for `(slot, state)` without allocation. */
  sourceX(slot: number): number {
    return (slot % this.columns) * this.cellWidthDevice;
  }

  sourceY(slot: number, state: LetterVisualState): number {
    const rowsPerBand = Math.ceil(this.maxGlyphSlots / this.columns);
    const bandRow = (slot / this.columns) | 0;
    const stateIndex = STATE_ROW_INDEX[state];
    return (stateIndex * rowsPerBand + bandRow) * this.cellHeightDevice;
  }

  stateHex(state: LetterVisualState): string {
    return this.stateColor(state);
  }
}

export function createGameGlyphAtlas(
  gameId: ArcadeThemeGameId,
  options: { fontSizePx?: number; dpr?: number; colorblindPreset?: ColorblindPreset; createSurface?: GlyphAtlasOptions['createSurface'] } = {},
): GlyphAtlas {
  const game = GAME_THEME_TOKENS[gameId];
  const semantic = SEMANTIC_PALETTES[options.colorblindPreset ?? 'none'];
  return new GlyphAtlas({
    fontSizePx: options.fontSizePx,
    dpr: options.dpr,
    createSurface: options.createSurface,
    colors: {
      typedHex: game.accentHex,
      nextHex: game.nextLetterHex,
      remainingHex: game.remainingLetterHex,
      errorHex: semantic.error.hex,
    },
  });
}

export interface WordLabelMetricsOut {
  plateX: number;
  plateY: number;
  plateWidth: number;
  plateHeight: number;
  plateContrastRatio: number;
  nextScale: number;
  errorLetterNudgePx: number;
}

export interface DrawAtlasWordLabelParams {
  readonly ctx: LabelDrawContextLike;
  readonly atlas: GlyphAtlas;
  readonly word: string;
  readonly centerX: number;
  readonly centerY: number;
  readonly typedCount: number;
  readonly locked?: boolean;
  readonly anyTargetLocked?: boolean;
  readonly errorOnNext?: boolean;
  readonly errorElapsedMs?: number;
  readonly pulsePhaseRad?: number;
  readonly reducedMotion?: boolean;
  readonly plateHex?: string;
  readonly plateAlpha?: number;
  /** Opacity of already-typed letters (default 0.78). Lower when typed letters burn away as effects. */
  readonly typedAlpha?: number;
  readonly worldBgHex?: string;
  readonly borderHex?: string;
  readonly out?: WordLabelMetricsOut;
}

const SCRATCH_LABEL_METRICS: WordLabelMetricsOut = {
  plateX: 0,
  plateY: 0,
  plateWidth: 0,
  plateHeight: 0,
  plateContrastRatio: 1,
  nextScale: 1,
  errorLetterNudgePx: 0,
};

function drawRoundedPlate(
  ctx: LabelDrawContextLike,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

/** Determine exact per-letter visual state according to §6.3. */
export function resolveLetterState(
  letterIndex: number,
  typedCount: number,
  errorOnNext: boolean,
): LetterVisualState {
  if (letterIndex < typedCount) return 'typed';
  if (letterIndex === typedCount) return errorOnNext ? 'error-on-next' : 'next';
  return 'remaining';
}

/**
 * Render a word label with dark translucent backing plate (>= 7:1 contrast),
 * 4-state per-letter treatment, underline + brackets on `next`, and <= 2 px
 * letter-only nudge on `error-on-next` — zero per-frame heap allocations.
 */
export function drawAtlasWordLabel(params: DrawAtlasWordLabelParams): WordLabelMetricsOut {
  const {
    ctx,
    atlas,
    word,
    centerX,
    centerY,
    typedCount,
    locked = false,
    anyTargetLocked = false,
    errorOnNext = false,
    errorElapsedMs = 0,
    pulsePhaseRad = 0,
    reducedMotion = false,
    plateHex = NEUTRAL_SWATCHES.step1.hex,
    plateAlpha = 0.92,
    typedAlpha = 0.78,
    worldBgHex = NEUTRAL_SWATCHES.step0.hex,
    borderHex = NEUTRAL_SWATCHES.step2.hex,
  } = params;

  const out = params.out ?? SCRATCH_LABEL_METRICS;
  const len = word.length;
  const padX = 12;
  const padY = 7;
  const advance = atlas.glyphAdvanceCss;
  const textWidth = len * advance;
  const plateWidth = Math.max(32, textWidth + padX * 2);
  const plateHeight = atlas.fontSizePx + padY * 2 + 4;
  const plateX = Math.round(centerX - plateWidth * 0.5);
  const plateY = Math.round(centerY - plateHeight * 0.5);

  // §4.3: Non-locked labels dim to ~70% opacity when another target is locked.
  const labelOpacity = anyTargetLocked && !locked ? 0.7 : 1;

  // Verify composited plate contrast (>= 7:1 for untyped remaining letters).
  const compositedPlate = compositeHexOver(plateHex, plateAlpha, worldBgHex);
  const contrast = wcagContrastRatio(atlas.colors.remainingHex, compositedPlate);

  // §6.3: Next letter subtle 1.0 -> 1.04 pulse (static 1.0 under reducedMotion or error).
  const nextScale =
    !reducedMotion && !errorOnNext ? 1 + 0.02 * (1 + Math.sin(pulsePhaseRad)) : 1;

  // §6.3: Error-on-next shakes THAT letter only, clamped strictly to <= 2 px (0 in reducedMotion).
  let errorNudgePx = 0;
  if (errorOnNext && !reducedMotion && errorElapsedMs >= 0 && errorElapsedMs <= 160) {
    const decay = 1 - errorElapsedMs / 160;
    const rawNudge = Math.sin(errorElapsedMs * 0.09) * MAX_ERROR_LETTER_NUDGE_PX * decay;
    errorNudgePx = Math.max(-MAX_ERROR_LETTER_NUDGE_PX, Math.min(MAX_ERROR_LETTER_NUDGE_PX, rawNudge));
  }

  ctx.save();

  // 1. Dark translucent plate (never blurred, crisp 4 px radius per Vector Instrument spec).
  ctx.globalAlpha = plateAlpha * labelOpacity;
  ctx.fillStyle = plateHex;
  drawRoundedPlate(ctx, plateX, plateY, plateWidth, plateHeight, 4);
  ctx.fill();

  // 2. Crisp 1 px plate rule (or 1.5 px accent rule when locked).
  ctx.globalAlpha = locked ? labelOpacity : 0.85 * labelOpacity;
  ctx.strokeStyle = locked ? atlas.colors.typedHex : borderHex;
  ctx.lineWidth = locked ? 1.5 : 1;
  drawRoundedPlate(ctx, plateX, plateY, plateWidth, plateHeight, 4);
  ctx.stroke();

  // 3. Locked target outer corner reticle brackets (§4.3).
  if (locked) {
    const rx = plateX - 4;
    const ry = plateY - 4;
    const rw = plateWidth + 8;
    const rh = plateHeight + 8;
    const arm = 5;
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = atlas.colors.typedHex;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx, ry + arm);
    ctx.lineTo(rx, ry);
    ctx.lineTo(rx + arm, ry);
    ctx.moveTo(rx + rw - arm, ry);
    ctx.lineTo(rx + rw, ry);
    ctx.lineTo(rx + rw, ry + arm);
    ctx.moveTo(rx, ry + rh - arm);
    ctx.lineTo(rx, ry + rh);
    ctx.lineTo(rx + arm, ry + rh);
    ctx.moveTo(rx + rw - arm, ry + rh);
    ctx.lineTo(rx + rw, ry + rh);
    ctx.lineTo(rx + rw, ry + rh - arm);
    ctx.stroke();
  }

  // 4. Per-letter glyphs from atlas (zero string slice / array allocation).
  const startX = centerX - textWidth * 0.5;
  const cellW = atlas.cellWidthCss;
  const cellH = atlas.cellHeightCss;

  if (!atlas.rasterized) {
    ctx.font = `500 ${atlas.fontSizePx}px ${atlas.fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }

  for (let i = 0; i < len; i++) {
    const rawState = resolveLetterState(i, typedCount, errorOnNext);
    const state =
      rawState === 'next' && anyTargetLocked && !locked ? 'remaining' : rawState;
    const code = word.charCodeAt(i);
    const slot = atlas.ensureCodePointSlot(code);

    const isNext = state === 'next' && (!anyTargetLocked || locked);
    const isErrorNext = state === 'error-on-next';
    const scale = isNext ? nextScale : 1;
    const nudgeX = isErrorNext ? errorNudgePx : 0;

    const glyphCenterX = startX + (i + 0.5) * advance + nudgeX;
    const glyphCenterY = centerY;

    // Typed letters are slightly dimmed accent; next & remaining stay crisp full opacity.
    ctx.globalAlpha = (state === 'typed' ? typedAlpha : 1) * labelOpacity;

    if (atlas.rasterized && atlas.surface && typeof ctx.drawImage === 'function' && slot >= 0) {
      const dw = cellW * scale;
      const dh = cellH * scale;
      ctx.drawImage(
        atlas.surface,
        atlas.sourceX(slot),
        atlas.sourceY(slot, state),
        atlas.cellWidthDevice,
        atlas.cellHeightDevice,
        glyphCenterX - dw * 0.5,
        glyphCenterY - dh * 0.52,
        dw,
        dh,
      );
    } else {
      ctx.fillStyle = atlas.stateHex(state);
      ctx.fillText(word[i], glyphCenterX, glyphCenterY);
    }

    // §6.3 & §6.4: Non-color shape backups for `next` (underline + cell micro-brackets) and `error-on-next` (notches).
    if (isNext) {
      const halfCell = advance * 0.46;
      const baseY = centerY + atlas.fontSizePx * 0.52;
      const topY = centerY - atlas.fontSizePx * 0.54;
      const tick = 2.5;
      ctx.globalAlpha = labelOpacity;
      ctx.strokeStyle = atlas.colors.nextHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(glyphCenterX - halfCell, baseY);
      ctx.lineTo(glyphCenterX + halfCell, baseY);
      ctx.stroke();

      // Subtle micro-brackets around expected glyph cell
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(glyphCenterX - halfCell, topY + tick);
      ctx.lineTo(glyphCenterX - halfCell, topY);
      ctx.lineTo(glyphCenterX - halfCell + tick, topY);
      ctx.moveTo(glyphCenterX + halfCell - tick, topY);
      ctx.lineTo(glyphCenterX + halfCell, topY);
      ctx.lineTo(glyphCenterX + halfCell, topY + tick);
      ctx.stroke();
    } else if (isErrorNext) {
      const halfCell = advance * 0.46;
      const baseY = centerY + atlas.fontSizePx * 0.52;
      const topY = centerY - atlas.fontSizePx * 0.54;
      ctx.globalAlpha = labelOpacity;
      ctx.strokeStyle = atlas.colors.errorHex;
      ctx.lineWidth = 2;
      ctx.beginPath();
      // Dashed/split bottom bar + top cross-tick so error differs from `next` without color
      ctx.moveTo(glyphCenterX - halfCell, baseY);
      ctx.lineTo(glyphCenterX - 1.5, baseY);
      ctx.moveTo(glyphCenterX + 1.5, baseY);
      ctx.lineTo(glyphCenterX + halfCell, baseY);
      ctx.moveTo(glyphCenterX - 3, topY - 1);
      ctx.lineTo(glyphCenterX + 3, topY + 3);
      ctx.moveTo(glyphCenterX + 3, topY - 1);
      ctx.lineTo(glyphCenterX - 3, topY + 3);
      ctx.stroke();
    }
  }

  ctx.restore();

  out.plateX = plateX;
  out.plateY = plateY;
  out.plateWidth = plateWidth;
  out.plateHeight = plateHeight;
  out.plateContrastRatio = contrast;
  out.nextScale = nextScale;
  out.errorLetterNudgePx = errorNudgePx;
  return out;
}

export interface LabelCollisionItem {
  id: number;
  /** Desired anchor center X in CSS pixels. */
  anchorX: number;
  /** Desired anchor center Y in CSS pixels. */
  anchorY: number;
  width: number;
  height: number;
  locked?: boolean;
  /** Higher threat wins placement priority (defaults to anchorY). */
  threat?: number;
  /** Output resolved center X (written in-place, zero heap allocation). */
  resolvedX: number;
  /** Output resolved center Y (written in-place, zero heap allocation). */
  resolvedY: number;
  /** Output signed vertical offset from clamped anchorY. */
  nudgeY: number;
}

export interface LabelCollisionOptions {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly maxVerticalNudgePx?: number;
  readonly gapPx?: number;
  readonly marginPx?: number;
}

export function labelBoxesOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  gapPx = 0,
): boolean {
  return (
    Math.abs(ax - bx) < (aw + bw) * 0.5 + gapPx - 1e-6 &&
    Math.abs(ay - by) < (ah + bh) * 0.5 + gapPx - 1e-6
  );
}

/**
 * Reusable zero-GC collision resolver backed by preallocated typed arrays.
 */
export class LabelCollisionResolver {
  private order: Int32Array;
  private placedX: Float64Array;
  private placedY: Float64Array;
  private placedW: Float64Array;
  private placedH: Float64Array;

  constructor(initialCapacity = 128) {
    const cap = Math.max(16, initialCapacity);
    this.order = new Int32Array(cap);
    this.placedX = new Float64Array(cap);
    this.placedY = new Float64Array(cap);
    this.placedW = new Float64Array(cap);
    this.placedH = new Float64Array(cap);
  }

  private ensureCapacity(count: number): void {
    if (count <= this.order.length) return;
    let cap = this.order.length;
    while (cap < count) cap *= 2;
    this.order = new Int32Array(cap);
    this.placedX = new Float64Array(cap);
    this.placedY = new Float64Array(cap);
    this.placedW = new Float64Array(cap);
    this.placedH = new Float64Array(cap);
  }

  private collidesWithPlaced(
    placedCount: number,
    cx: number,
    cy: number,
    w: number,
    h: number,
    gapPx: number,
  ): boolean {
    for (let i = 0; i < placedCount; i++) {
      if (
        labelBoxesOverlap(
          cx,
          cy,
          w,
          h,
          this.placedX[i],
          this.placedY[i],
          this.placedW[i],
          this.placedH[i],
          gapPx,
        )
      ) {
        return true;
      }
    }
    return false;
  }

  resolve(
    items: LabelCollisionItem[],
    options: LabelCollisionOptions,
    count = items.length,
  ): number {
    const n = Math.max(0, Math.min(count, items.length));
    if (n === 0) return 0;
    this.ensureCapacity(n);

    const maxNudge = options.maxVerticalNudgePx ?? MAX_VERTICAL_NUDGE_PX;
    const gapPx = options.gapPx ?? 4;
    const margin = options.marginPx ?? 6;
    const vw = Math.max(64, options.viewportWidth);
    const vh = Math.max(64, options.viewportHeight);

    for (let i = 0; i < n; i++) {
      this.order[i] = i;
    }

    // In-place insertion sort on `this.order`: locked first, higher threat/anchorY next, lower id tie-break.
    for (let i = 1; i < n; i++) {
      const idx = this.order[i];
      const cur = items[idx];
      const curLocked = cur.locked ? 1 : 0;
      const curThreat = cur.threat ?? cur.anchorY;
      let j = i - 1;
      while (j >= 0) {
        const other = items[this.order[j]];
        const otherLocked = other.locked ? 1 : 0;
        const otherThreat = other.threat ?? other.anchorY;
        const swap =
          curLocked > otherLocked ||
          (curLocked === otherLocked &&
            (curThreat > otherThreat || (curThreat === otherThreat && cur.id < other.id)));
        if (!swap) break;
        this.order[j + 1] = this.order[j];
        j--;
      }
      this.order[j + 1] = idx;
    }

    let placedCount = 0;

    for (let p = 0; p < n; p++) {
      const item = items[this.order[p]];
      const boxW = Math.min(item.width, Math.max(16, vw - margin * 2));
      const boxH = Math.min(item.height, Math.max(16, vh - margin * 2));
      const minX = margin + boxW * 0.5;
      const maxX = Math.max(minX, vw - margin - boxW * 0.5);
      const minY = margin + boxH * 0.5;
      const maxY = Math.max(minY, vh - margin - boxH * 0.5);

      const baseX = Math.max(minX, Math.min(maxX, item.anchorX));
      const baseY = Math.max(minY, Math.min(maxY, item.anchorY));

      let chosenX = baseX;
      let chosenY = baseY;
      let found = !this.collidesWithPlaced(placedCount, baseX, baseY, boxW, boxH, gapPx);

      // Primary pass (§6.3): deterministic symmetric vertical nudge up to maxNudge (24 px).
      if (!found) {
        for (let delta = 2; delta <= maxNudge && !found; delta += 2) {
          const upY = baseY - delta;
          if (upY >= minY && !this.collidesWithPlaced(placedCount, baseX, upY, boxW, boxH, gapPx)) {
            chosenY = upY;
            found = true;
            break;
          }
          const downY = baseY + delta;
          if (downY <= maxY && !this.collidesWithPlaced(placedCount, baseX, downY, boxW, boxH, gapPx)) {
            chosenY = downY;
            found = true;
            break;
          }
        }
      }

      // Secondary pass: if a stacked cluster still overlaps after ±24 px at baseX,
      // try horizontal nudge with ±24 px vertical window first so vertical drift stays <= 24 px!
      if (!found) {
        const stepX = Math.max(16, Math.ceil((boxW + gapPx) * 0.5));
        for (let dxAbs = stepX; dxAbs <= vw && !found; dxAbs += stepX) {
          for (let dir = -1; dir <= 1 && !found; dir += 2) {
            const candX = baseX + dir * dxAbs;
            if (candX < minX || candX > maxX) continue;
            if (!this.collidesWithPlaced(placedCount, candX, baseY, boxW, boxH, gapPx)) {
              chosenX = candX;
              chosenY = baseY;
              found = true;
              break;
            }
            for (let delta = 4; delta <= maxNudge && !found; delta += 4) {
              const upY = baseY - delta;
              if (upY >= minY && !this.collidesWithPlaced(placedCount, candX, upY, boxW, boxH, gapPx)) {
                chosenX = candX;
                chosenY = upY;
                found = true;
                break;
              }
              const downY = baseY + delta;
              if (downY <= maxY && !this.collidesWithPlaced(placedCount, candX, downY, boxW, boxH, gapPx)) {
                chosenX = candX;
                chosenY = downY;
                found = true;
                break;
              }
            }
          }
        }
      }

      // Final full-arena grid sweep if horizontal corridor at ±24 px is completely saturated.
      if (!found) {
        let bestCost = Infinity;
        const stepY = Math.max(8, Math.floor((boxH + gapPx) * 0.5));
        const stepX = Math.max(16, Math.floor((boxW + gapPx) * 0.5));
        for (let cy = minY; cy <= maxY; cy += stepY) {
          for (let cx = minX; cx <= maxX; cx += stepX) {
            if (this.collidesWithPlaced(placedCount, cx, cy, boxW, boxH, gapPx)) continue;
            const cost = (cx - baseX) * (cx - baseX) + (cy - baseY) * (cy - baseY) * 2;
            if (cost < bestCost) {
              bestCost = cost;
              chosenX = cx;
              chosenY = cy;
              found = true;
            }
          }
        }
      }

      item.resolvedX = chosenX;
      item.resolvedY = chosenY;
      item.nudgeY = chosenY - baseY;

      this.placedX[placedCount] = chosenX;
      this.placedY[placedCount] = chosenY;
      this.placedW[placedCount] = boxW;
      this.placedH[placedCount] = boxH;
      placedCount++;
    }

    return placedCount;
  }
}

const DEFAULT_COLLISION_RESOLVER = new LabelCollisionResolver(128);

/**
 * Deterministic zero-GC label separation pass.
 * Mutates `resolvedX`, `resolvedY`, and `nudgeY` in place on `items[0..count-1]`.
 */
export function resolveLabelCollisions(
  items: LabelCollisionItem[],
  options: LabelCollisionOptions,
  count = items.length,
): number {
  return DEFAULT_COLLISION_RESOLVER.resolve(items, options, count);
}
