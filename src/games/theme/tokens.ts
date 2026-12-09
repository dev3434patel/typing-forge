import type { GameId } from '../engine/types';

/**
 * §6.4 & §6.5 — Vector Instrument Theme Tokens, Colorblind Simulation & Motion System
 *
 * Covers all 8 Arcade modes plus Signal Run (`signal-run`), 5-step neutral scale,
 * semantic indicators backed by geometric shapes/strokes (color is never sole signal),
 * WCAG 2.x contrast calculation, linearized LMS dichromacy simulation + CIE Lab Delta-E,
 * and interruptible motion duration/easing tokens with reduced-motion compliance.
 */

export type ArcadeThemeGameId = GameId | 'signal-run';

export const ALL_ARCADE_GAME_IDS: readonly ArcadeThemeGameId[] = [
  'word-invaders',
  'ghost-gp',
  'daily-gauntlet',
  'rhythm-typing',
  'key-tower',
  'snake-words',
  'lava-rise',
  'boss-duel',
  'signal-run',
] as const;

export type ColorblindPreset = 'none' | 'deuteranopia' | 'protanopia' | 'tritanopia';

export const COLORBLIND_PRESETS_LIST: readonly ColorblindPreset[] = [
  'none',
  'deuteranopia',
  'protanopia',
  'tritanopia',
] as const;

export interface ColorSwatch {
  readonly name: string;
  readonly cssVar: string;
  readonly hex: string;
  readonly hsl: string;
  readonly role: string;
}

/**
 * 5-step Vector Instrument neutral ramp.
 * Near-black matte surfaces keep energy strokes crisp and text above 15:1 contrast.
 */
export const NEUTRAL_SWATCHES = {
  step0: {
    name: 'Void Base',
    cssVar: '--arc-neutral-0',
    hex: '#07090E',
    hsl: 'hsl(223 33% 4%)',
    role: 'Primary world canvas backdrop',
  },
  step1: {
    name: 'Instrument Plate',
    cssVar: '--arc-neutral-1',
    hex: '#0D111A',
    hsl: 'hsl(222 33% 8%)',
    role: 'Word label backing plate and matte HUD bar fill',
  },
  step2: {
    name: 'Hairline Rule',
    cssVar: '--arc-neutral-2',
    hex: '#1C2434',
    hsl: 'hsl(220 30% 16%)',
    role: '1 px structural borders, grid rules, inactive slots',
  },
  step3: {
    name: 'Telemetry Muted',
    cssVar: '--arc-neutral-3',
    hex: '#93A1B8',
    hsl: 'hsl(217 21% 65%)',
    role: 'Small-caps HUD captions, secondary unit labels',
  },
  step4: {
    name: 'Phosphor Ink',
    cssVar: '--arc-neutral-4',
    hex: '#EEF2F8',
    hsl: 'hsl(216 42% 95%)',
    role: 'Untyped remaining word letters and primary tabular readouts',
  },
} as const satisfies Record<'step0' | 'step1' | 'step2' | 'step3' | 'step4', ColorSwatch>;

export type NeutralStepKey = keyof typeof NEUTRAL_SWATCHES;

export type SemanticStateKey = 'correct' | 'error' | 'warn' | 'focus';

export type SemanticShapeCue =
  | 'check-tick'
  | 'cross-notch'
  | 'triangle-beacon'
  | 'corner-brackets';

export type SemanticStrokePattern = 'solid' | 'dashed' | 'dotted' | 'double-bracket';

export interface SemanticToken {
  readonly key: SemanticStateKey;
  readonly cssVar: `--arc-${SemanticStateKey}`;
  readonly hex: string;
  readonly hsl: string;
  /** Non-color geometric shape backup so color is never the sole signal (§6.4 / §13). */
  readonly shape: SemanticShapeCue;
  /** ASCII/geometric symbol (never emoji per §6.2). */
  readonly glyph: '✓' | '×' | '▲' | '[ ]';
  readonly strokePattern: SemanticStrokePattern;
  readonly positionCue: string;
}

export type SemanticPalette = Readonly<Record<SemanticStateKey, SemanticToken>>;

const SEMANTIC_META: Readonly<
  Record<
    SemanticStateKey,
    Pick<SemanticToken, 'key' | 'cssVar' | 'shape' | 'glyph' | 'strokePattern' | 'positionCue'>
  >
> = {
  correct: {
    key: 'correct',
    cssVar: '--arc-correct',
    shape: 'check-tick',
    glyph: '✓',
    strokePattern: 'solid',
    positionCue: 'Completed prefix advance + solid baseline bar',
  },
  error: {
    key: 'error',
    cssVar: '--arc-error',
    shape: 'cross-notch',
    glyph: '×',
    strokePattern: 'dashed',
    positionCue: 'Expected-letter notch + dashed input dock rule',
  },
  warn: {
    key: 'warn',
    cssVar: '--arc-warn',
    shape: 'triangle-beacon',
    glyph: '▲',
    strokePattern: 'dotted',
    positionCue: 'Top-edge telemetry banner + triangle marker',
  },
  focus: {
    key: 'focus',
    cssVar: '--arc-focus',
    shape: 'corner-brackets',
    glyph: '[ ]',
    strokePattern: 'double-bracket',
    positionCue: '4-corner reticle brackets + next-letter underline',
  },
};

function buildSemanticPalette(colors: Record<SemanticStateKey, { hex: string; hsl: string }>): SemanticPalette {
  return {
    correct: { ...SEMANTIC_META.correct, ...colors.correct },
    error: { ...SEMANTIC_META.error, ...colors.error },
    warn: { ...SEMANTIC_META.warn, ...colors.warn },
    focus: { ...SEMANTIC_META.focus, ...colors.focus },
  };
}

/**
 * Semantic palettes tuned for standard trichromacy ('none') and each dichromacy preset.
 * Luminance steps AND opponent-axis coordinates are separated so every pair remains
 * distinguishable even under simulated cone loss.
 */
export const SEMANTIC_PALETTES: Readonly<Record<ColorblindPreset, SemanticPalette>> = {
  none: buildSemanticPalette({
    correct: { hex: '#4AF7D4', hsl: 'hsl(168 91% 63%)' },
    error: { hex: '#FF5C6C', hsl: 'hsl(354 100% 68%)' },
    warn: { hex: '#FFC43D', hsl: 'hsl(42 100% 62%)' },
    focus: { hex: '#549BFF', hsl: 'hsl(215 100% 66%)' },
  }),
  deuteranopia: buildSemanticPalette({
    correct: { hex: '#7CE8FF', hsl: 'hsl(191 100% 74%)' },
    error: { hex: '#E86A24', hsl: 'hsl(21 81% 53%)' },
    warn: { hex: '#FFE14D', hsl: 'hsl(50 100% 65%)' },
    focus: { hex: '#3B7CFF', hsl: 'hsl(220 100% 62%)' },
  }),
  protanopia: buildSemanticPalette({
    correct: { hex: '#82ECFF', hsl: 'hsl(190 100% 75%)' },
    error: { hex: '#F07828', hsl: 'hsl(24 87% 55%)' },
    warn: { hex: '#FFE45C', hsl: 'hsl(50 100% 68%)' },
    focus: { hex: '#4280FF', hsl: 'hsl(220 100% 63%)' },
  }),
  tritanopia: buildSemanticPalette({
    correct: { hex: '#62F7E8', hsl: 'hsl(174 90% 68%)' },
    error: { hex: '#FF4F64', hsl: 'hsl(353 100% 65%)' },
    warn: { hex: '#FFB899', hsl: 'hsl(18 100% 80%)' },
    focus: { hex: '#28A9C8', hsl: 'hsl(192 67% 47%)' },
  }),
};

export interface GameThemeTokens {
  readonly gameId: ArcadeThemeGameId;
  readonly title: string;
  readonly accentName: string;
  readonly accentHex: string;
  readonly accentHsl: string;
  /** Deep near-black background with a single subtle game hue tint (§6.1). */
  readonly worldBgHex: string;
  readonly worldBgHsl: string;
  /** Label backing plate base hex and alpha (contrast >= 7:1 for untyped letters). */
  readonly plateHex: string;
  readonly plateAlpha: number;
  readonly nextLetterHex: string;
  readonly remainingLetterHex: string;
  readonly parallaxKind: 'tilted-grid' | 'sector-lanes' | 'chrono-rail' | 'beat-staves' | 'defense-corridors' | 'lattice-field' | 'thermal-strata' | 'hex-reticle' | 'carrier-contour';
}

/**
 * Single-accent Vector Instrument definitions across all 9 games.
 * Every `accentHex` and untyped text token achieves >= 7:1 WCAG contrast on its composited label plate.
 */
export const GAME_THEME_TOKENS: Readonly<Record<ArcadeThemeGameId, GameThemeTokens>> = {
  'word-invaders': {
    gameId: 'word-invaders',
    title: 'Word Invaders',
    accentName: 'Ion Periwinkle',
    accentHex: '#A99BFF',
    accentHsl: 'hsl(248 100% 80%)',
    worldBgHex: '#080913',
    worldBgHsl: 'hsl(235 41% 5%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'tilted-grid',
  },
  'ghost-gp': {
    gameId: 'ghost-gp',
    title: 'Ghost GP',
    accentName: 'Telemetry Coral',
    accentHex: '#FF8A80',
    accentHsl: 'hsl(5 100% 75%)',
    worldBgHex: '#11090B',
    worldBgHsl: 'hsl(345 31% 5%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'sector-lanes',
  },
  'daily-gauntlet': {
    gameId: 'daily-gauntlet',
    title: 'Daily Gauntlet',
    accentName: 'Chronometer Lime',
    accentHex: '#FF8A2A',
    accentHsl: 'hsl(78 100% 62%)',
    worldBgHex: '#0B0F07',
    worldBgHsl: 'hsl(90 36% 4%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'chrono-rail',
  },
  'rhythm-typing': {
    gameId: 'rhythm-typing',
    title: 'Rhythm Typing',
    accentName: 'Oscilloscope Cyan',
    accentHex: '#2EE6FF',
    accentHsl: 'hsl(187 100% 59%)',
    worldBgHex: '#060E13',
    worldBgHsl: 'hsl(203 52% 5%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'beat-staves',
  },
  'key-tower': {
    gameId: 'key-tower',
    title: 'Key Tower Defense',
    accentName: 'Bastion Chartreuse',
    accentHex: '#9BE83A',
    accentHsl: 'hsl(87 80% 57%)',
    worldBgHex: '#090F07',
    worldBgHsl: 'hsl(105 36% 4%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'defense-corridors',
  },
  'snake-words': {
    gameId: 'snake-words',
    title: 'Snake Words',
    accentName: 'Vector Emerald',
    accentHex: '#38E8A6',
    accentHsl: 'hsl(158 79% 56%)',
    worldBgHex: '#06100D',
    worldBgHsl: 'hsl(162 45% 4%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'lattice-field',
  },
  'lava-rise': {
    gameId: 'lava-rise',
    title: 'Lava Rise',
    accentName: 'Thermal Amber',
    accentHex: '#FFA14A',
    accentHsl: 'hsl(29 100% 65%)',
    worldBgHex: '#120B06',
    worldBgHsl: 'hsl(25 50% 5%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'thermal-strata',
  },
  'boss-duel': {
    gameId: 'boss-duel',
    title: 'Boss Duel',
    accentName: 'Signal Magenta',
    accentHex: '#F48CFF',
    accentHsl: 'hsl(294 100% 77%)',
    worldBgHex: '#100813',
    worldBgHsl: 'hsl(284 41% 5%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'hex-reticle',
  },
  'signal-run': {
    gameId: 'signal-run',
    title: 'Signal Run',
    accentName: 'Carrier Teal',
    accentHex: '#4AF2EA',
    accentHsl: 'hsl(177 86% 62%)',
    worldBgHex: '#061012',
    worldBgHsl: 'hsl(190 50% 5%)',
    plateHex: NEUTRAL_SWATCHES.step1.hex,
    plateAlpha: 0.92,
    nextLetterHex: '#FFFFFF',
    remainingLetterHex: NEUTRAL_SWATCHES.step4.hex,
    parallaxKind: 'carrier-contour',
  },
};

/** §6.5 Motion duration tokens in milliseconds (tune). */
export const MOTION_DURATIONS_MS = {
  fast: 90,
  base: 160,
  slow: 280,
} as const;

export const MOTION_EASINGS = {
  /** Entrances use responsive ease-out. */
  enter: 'cubic-bezier(0.16, 1, 0.3, 1)',
  /** Exits use crisp ease-in. */
  exit: 'cubic-bezier(0.7, 0, 0.84, 0)',
  linear: 'linear',
  /** Springs reserved strictly for physical world objects. */
  physicalSpring: { stiffness: 380, damping: 28, mass: 1 },
} as const;

export interface ResolvedMotionPolicy {
  readonly durationsMs: { readonly fast: number; readonly base: number; readonly slow: number };
  readonly allowShake: boolean;
  readonly allowParallax: boolean;
  readonly allowHitStop: boolean;
  readonly allowPulse: boolean;
  readonly particlePolicy: 'pooled-additive' | 'static-marker-only';
}

export function resolveMotionPolicy(reducedMotion: boolean): ResolvedMotionPolicy {
  if (reducedMotion) {
    return {
      durationsMs: { fast: 0, base: 0, slow: 0 },
      allowShake: false,
      allowParallax: false,
      allowHitStop: false,
      allowPulse: false,
      particlePolicy: 'static-marker-only',
    };
  }
  return {
    durationsMs: MOTION_DURATIONS_MS,
    allowShake: true,
    allowParallax: true,
    allowHitStop: true,
    allowPulse: true,
    particlePolicy: 'pooled-additive',
  };
}

export interface RgbTuple {
  readonly r: number; // 0..255
  readonly g: number; // 0..255
  readonly b: number; // 0..255
}

export function parseHexRgb(hex: string): RgbTuple {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (clean.length === 6 || clean.length === 8) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  throw new Error(`Unsupported hex color format: "${hex}"`);
}

export function formatRgbHex(rgb: RgbTuple): string {
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0').toUpperCase();
  return `#${byte(rgb.r)}${byte(rgb.g)}${byte(rgb.b)}`;
}

export function srgbChannelToLinear(channel8Bit: number): number {
  const v = Math.max(0, Math.min(255, channel8Bit)) / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function linearChannelToSrgb(linear: number): number {
  const c = Math.max(0, Math.min(1, linear));
  const v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

/** WCAG 2.x relative luminance in [0, 1]. */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHexRgb(hex);
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

/** Alpha-composite foreground hex over opaque background hex in sRGB space. */
export function compositeHexOver(fgHex: string, fgAlpha: number, bgHex: string): string {
  const a = Math.max(0, Math.min(1, fgAlpha));
  const fg = parseHexRgb(fgHex);
  const bg = parseHexRgb(bgHex);
  return formatRgbHex({
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
  });
}

/** WCAG 2.x contrast ratio in [1, 21]. */
export function wcagContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Effective composited label plate hex for a given game theme. */
export function effectiveGamePlateHex(gameId: ArcadeThemeGameId): string {
  const theme = GAME_THEME_TOKENS[gameId];
  return compositeHexOver(theme.plateHex, theme.plateAlpha, theme.worldBgHex);
}

/**
 * LMS dichromacy simulation matrices (Viénot, Brettel & Mollon 1999 in Hunt-Pointer-Estevez / sRGB-D65 LMS space).
 * Operates on linearized RGB -> LMS -> simulated LMS -> linearized RGB.
 */
const RGB_TO_LMS: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]] = [
  [0.31399022, 0.63951294, 0.04649755],
  [0.15537241, 0.75789446, 0.08670142],
  [0.01775239, 0.10944209, 0.87256922],
];

const LMS_TO_RGB: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]] = [
  [5.47221206, -4.6419601, 0.16963708],
  [-1.1252419, 2.29317094, -0.1678952],
  [0.02980165, -0.19318073, 1.16364789],
];

const LMS_CVD_MATRICES: Readonly<
  Record<
    Exclude<ColorblindPreset, 'none'>,
    readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]
  >
> = {
  protanopia: [
    [0, 1.05118294, -0.05116099],
    [0, 1, 0],
    [0, 0, 1],
  ],
  deuteranopia: [
    [1, 0, 0],
    [0.9513092, 0, 0.04866992],
    [0, 0, 1],
  ],
  tritanopia: [
    [1, 0, 0],
    [0, 1, 0],
    [-0.86744736, 1.86727089, 0],
  ],
};

function matMul3(
  m: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]],
  v: readonly [number, number, number],
): [number, number, number] {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

/** Simulate how `hex` is perceived under deuteranopia, protanopia, or tritanopia. */
export function simulateColorblindHex(hex: string, mode: ColorblindPreset): string {
  if (mode === 'none') return formatRgbHex(parseHexRgb(hex));
  const { r, g, b } = parseHexRgb(hex);
  const lin: [number, number, number] = [srgbChannelToLinear(r), srgbChannelToLinear(g), srgbChannelToLinear(b)];
  const lms = matMul3(RGB_TO_LMS, lin);
  const simLms = matMul3(LMS_CVD_MATRICES[mode], lms);
  const simLin = matMul3(LMS_TO_RGB, simLms);
  return formatRgbHex({
    r: linearChannelToSrgb(simLin[0]),
    g: linearChannelToSrgb(simLin[1]),
    b: linearChannelToSrgb(simLin[2]),
  });
}

/** LMS Daltonization shift compensating error onto visible channels for a given CVD mode. */
export function daltonizeHex(hex: string, mode: ColorblindPreset): string {
  if (mode === 'none') return formatRgbHex(parseHexRgb(hex));
  const orig = parseHexRgb(hex);
  const sim = parseHexRgb(simulateColorblindHex(hex, mode));
  const errR = orig.r - sim.r;
  const errG = orig.g - sim.g;
  const errB = orig.b - sim.b;
  if (mode === 'tritanopia') {
    return formatRgbHex({
      r: orig.r + errB * 0.7,
      g: orig.g + errB * 0.7,
      b: orig.b,
    });
  }
  return formatRgbHex({
    r: orig.r,
    g: orig.g + errR * 0.7,
    b: orig.b + errR * 0.7 + errG * 0.3,
  });
}

export interface CieLab {
  readonly L: number;
  readonly a: number;
  readonly b: number;
}

/** Convert sRGB hex (D65) to CIE 1976 L*a*b* coordinates. */
export function hexToCieLab(hex: string): CieLab {
  const { r, g, b } = parseHexRgb(hex);
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);

  // Linear sRGB to CIE XYZ (D65)
  const x = (0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) / 0.95047;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = (0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl) / 1.08883;

  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

/** CIE76 Euclidean perceptual distance in L*a*b* space. */
export function deltaE76(hexA: string, hexB: string): number {
  const labA = hexToCieLab(hexA);
  const labB = hexToCieLab(hexB);
  return Math.hypot(labA.L - labB.L, labA.a - labB.a, labA.b - labB.b);
}

export interface ResolvedArcadeTheme {
  readonly game: GameThemeTokens;
  readonly neutrals: typeof NEUTRAL_SWATCHES;
  readonly semantic: SemanticPalette;
  readonly colorblindPreset: ColorblindPreset;
  readonly motion: ResolvedMotionPolicy;
  readonly cssVariables: Readonly<Record<string, string>>;
}

export function buildThemeCssVariables(
  gameId: ArcadeThemeGameId,
  colorblindPreset: ColorblindPreset = 'none',
): Record<string, string> {
  const game = GAME_THEME_TOKENS[gameId];
  const semantic = SEMANTIC_PALETTES[colorblindPreset];
  return {
    '--arc-neutral-0': NEUTRAL_SWATCHES.step0.hex,
    '--arc-neutral-1': NEUTRAL_SWATCHES.step1.hex,
    '--arc-neutral-2': NEUTRAL_SWATCHES.step2.hex,
    '--arc-neutral-3': NEUTRAL_SWATCHES.step3.hex,
    '--arc-neutral-4': NEUTRAL_SWATCHES.step4.hex,
    '--arc-correct': semantic.correct.hex,
    '--arc-error': semantic.error.hex,
    '--arc-warn': semantic.warn.hex,
    '--arc-focus': semantic.focus.hex,
    '--arc-accent': game.accentHex,
    '--arc-world-bg': game.worldBgHex,
    '--arc-plate-bg': game.plateHex,
    '--arc-motion-fast': `${MOTION_DURATIONS_MS.fast}ms`,
    '--arc-motion-base': `${MOTION_DURATIONS_MS.base}ms`,
    '--arc-motion-slow': `${MOTION_DURATIONS_MS.slow}ms`,
  };
}

export function resolveArcadeTheme(
  gameId: ArcadeThemeGameId,
  options: { colorblindPreset?: ColorblindPreset; reducedMotion?: boolean } = {},
): ResolvedArcadeTheme {
  const preset = options.colorblindPreset ?? 'none';
  const reducedMotion = options.reducedMotion ?? false;
  return {
    game: GAME_THEME_TOKENS[gameId],
    neutrals: NEUTRAL_SWATCHES,
    semantic: SEMANTIC_PALETTES[preset],
    colorblindPreset: preset,
    motion: resolveMotionPolicy(reducedMotion),
    cssVariables: buildThemeCssVariables(gameId, preset),
  };
}
