import { describe, expect, it, vi } from 'vitest';
import {
  ALL_ARCADE_GAME_IDS,
  COLORBLIND_PRESETS_LIST,
  GAME_THEME_TOKENS,
  MOTION_DURATIONS_MS,
  NEUTRAL_SWATCHES,
  SEMANTIC_PALETTES,
  deltaE76,
  effectiveGamePlateHex,
  relativeLuminance,
  resolveArcadeTheme,
  resolveMotionPolicy,
  simulateColorblindHex,
  wcagContrastRatio,
  type SemanticStateKey,
} from '../tokens';
import {
  GlyphAtlas,
  MAX_ATLAS_DPR,
  MAX_ERROR_LETTER_NUDGE_PX,
  MAX_VERTICAL_NUDGE_PX,
  clampAtlasDpr,
  computeLabelFontSizePx,
  createGameGlyphAtlas,
  drawAtlasWordLabel,
  labelBoxesOverlap,
  resolveLabelCollisions,
  resolveLetterState,
  type AtlasCanvasLike,
  type LabelCollisionItem,
  type LabelDrawContextLike,
  type WordLabelMetricsOut,
} from '../glyph-atlas';

function createMockAtlasSurface(width: number, height: number): AtlasCanvasLike {
  const ctx = {
    font: '',
    textAlign: 'center' as CanvasTextAlign,
    textBaseline: 'middle' as CanvasTextBaseline,
    fillStyle: '#FFFFFF',
    clearRect: vi.fn(),
    fillText: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 12 }),
  };
  return {
    width,
    height,
    getContext: () => ctx,
  };
}

function createMockDrawContext(): LabelDrawContextLike & { drawImageCalls: number } {
  const mock = {
    drawImageCalls: 0,
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '',
    textAlign: 'center' as CanvasTextAlign,
    textBaseline: 'middle' as CanvasTextBaseline,
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(() => {
      mock.drawImageCalls++;
    }),
  };
  return mock;
}

describe('Vector Instrument theme tokens (§6.4 & §6.5)', () => {
  it('defines all 9 games including signal-run with >= 7:1 label plate contrast', () => {
    expect(ALL_ARCADE_GAME_IDS).toHaveLength(9);
    expect(ALL_ARCADE_GAME_IDS).toContain('signal-run');

    for (const gameId of ALL_ARCADE_GAME_IDS) {
      const theme = GAME_THEME_TOKENS[gameId];
      const compositedPlate = effectiveGamePlateHex(gameId);

      const remainingContrast = wcagContrastRatio(theme.remainingLetterHex, compositedPlate);
      const nextContrast = wcagContrastRatio(theme.nextLetterHex, compositedPlate);
      const accentPlateContrast = wcagContrastRatio(theme.accentHex, compositedPlate);
      const accentWorldContrast = wcagContrastRatio(theme.accentHex, theme.worldBgHex);

      expect(remainingContrast).toBeGreaterThanOrEqual(7.0);
      expect(nextContrast).toBeGreaterThanOrEqual(7.0);
      expect(accentPlateContrast).toBeGreaterThanOrEqual(7.0);
      expect(accentWorldContrast).toBeGreaterThanOrEqual(7.0);
    }
  });

  it('gives every semantic token non-color shape, stroke, and position descriptors', () => {
    for (const preset of COLORBLIND_PRESETS_LIST) {
      const palette = SEMANTIC_PALETTES[preset];
      const shapes = new Set<string>();
      const patterns = new Set<string>();
      const glyphs = new Set<string>();

      for (const key of ['correct', 'error', 'warn', 'focus'] as const) {
        const token = palette[key];
        shapes.add(token.shape);
        patterns.add(token.strokePattern);
        glyphs.add(token.glyph);
        expect(wcagContrastRatio(token.hex, NEUTRAL_SWATCHES.step1.hex)).toBeGreaterThanOrEqual(4.5);
      }

      // All 4 semantic states have distinct geometric shapes, stroke patterns, and non-emoji glyphs.
      expect(shapes.size).toBe(4);
      expect(patterns.size).toBe(4);
      expect(glyphs.size).toBe(4);
    }
  });

  it('maintains pairwise Delta-E / luminance distinguishability under deuteranopia, protanopia, and tritanopia simulators', () => {
    const keys: readonly SemanticStateKey[] = ['correct', 'error', 'warn', 'focus'];
    const simulators = ['deuteranopia', 'protanopia', 'tritanopia'] as const;

    for (const simulator of simulators) {
      // 1. Default 'none' palette simulated under CVD remains distinguishable across all 6 pairs
      const defaultPalette = SEMANTIC_PALETTES.none;
      for (let i = 0; i < keys.length; i++) {
        for (let j = i + 1; j < keys.length; j++) {
          const simA = simulateColorblindHex(defaultPalette[keys[i]].hex, simulator);
          const simB = simulateColorblindHex(defaultPalette[keys[j]].hex, simulator);
          const dE = deltaE76(simA, simB);
          const lumGap = Math.abs(relativeLuminance(simA) - relativeLuminance(simB));
          expect(
            dE >= 20 || lumGap >= 0.15,
            `default pair ${keys[i]}-${keys[j]} under ${simulator}: dE=${dE.toFixed(2)}, lumGap=${lumGap.toFixed(3)}`,
          ).toBe(true);
          expect(dE).toBeGreaterThanOrEqual(20);
        }
      }

      // 2. Dedicated CVD preset simulated under its target CVD achieves strong separation (>= 20 Delta-E)
      const presetPalette = SEMANTIC_PALETTES[simulator];
      for (let i = 0; i < keys.length; i++) {
        for (let j = i + 1; j < keys.length; j++) {
          const simA = simulateColorblindHex(presetPalette[keys[i]].hex, simulator);
          const simB = simulateColorblindHex(presetPalette[keys[j]].hex, simulator);
          const dE = deltaE76(simA, simB);
          expect(
            dE,
            `preset ${simulator} pair ${keys[i]}-${keys[j]}: dE=${dE.toFixed(2)}`,
          ).toBeGreaterThanOrEqual(20);
        }
      }
    }
  });

  it('exposes exact motion duration tokens and disables motion under reducedMotion', () => {
    expect(MOTION_DURATIONS_MS).toEqual({ fast: 90, base: 160, slow: 280 });

    const standard = resolveMotionPolicy(false);
    expect(standard.allowShake).toBe(true);
    expect(standard.allowHitStop).toBe(true);
    expect(standard.particlePolicy).toBe('pooled-additive');

    const reduced = resolveMotionPolicy(true);
    expect(reduced.durationsMs).toEqual({ fast: 0, base: 0, slow: 0 });
    expect(reduced.allowShake).toBe(false);
    expect(reduced.allowParallax).toBe(false);
    expect(reduced.allowHitStop).toBe(false);
    expect(reduced.allowPulse).toBe(false);
    expect(reduced.particlePolicy).toBe('static-marker-only');

    const resolved = resolveArcadeTheme('signal-run', { colorblindPreset: 'deuteranopia', reducedMotion: true });
    expect(resolved.cssVariables['--arc-accent']).toBe(GAME_THEME_TOKENS['signal-run'].accentHex);
    expect(resolved.motion.allowShake).toBe(false);
  });
});

describe('DPR-capped GlyphAtlas & drawAtlasWordLabel (§6.3)', () => {
  it('caps DPR at <= 2 and enforces >= 16 px mobile font floor', () => {
    expect(clampAtlasDpr(0.5)).toBe(1);
    expect(clampAtlasDpr(1.5)).toBe(1.5);
    expect(clampAtlasDpr(3)).toBe(MAX_ATLAS_DPR);
    expect(clampAtlasDpr(4)).toBe(2);

    expect(computeLabelFontSizePx(180, { mobile: true })).toBeGreaterThanOrEqual(16);
    expect(computeLabelFontSizePx(400, { textScale: 1 })).toBe(20);
    expect(computeLabelFontSizePx(400, { textScale: 1.5 })).toBe(30);
  });

  it('pre-rasterizes glyphs across 4 states and blits via drawImage with <= 2 px error nudge', () => {
    const atlas = createGameGlyphAtlas('word-invaders', {
      dpr: 3,
      fontSizePx: 20,
      createSurface: createMockAtlasSurface,
    });
    expect(atlas.dpr).toBe(2);
    expect(atlas.rasterized).toBe(true);
    expect(atlas.bakedGlyphCount).toBeGreaterThan(90);

    expect(resolveLetterState(0, 2, false)).toBe('typed');
    expect(resolveLetterState(1, 2, false)).toBe('typed');
    expect(resolveLetterState(2, 2, false)).toBe('next');
    expect(resolveLetterState(2, 2, true)).toBe('error-on-next');
    expect(resolveLetterState(3, 2, true)).toBe('remaining');

    const ctx = createMockDrawContext();
    const out: WordLabelMetricsOut = {
      plateX: 0,
      plateY: 0,
      plateWidth: 0,
      plateHeight: 0,
      plateContrastRatio: 0,
      nextScale: 0,
      errorLetterNudgePx: 0,
    };

    drawAtlasWordLabel({
      ctx,
      atlas,
      word: 'vector',
      centerX: 320,
      centerY: 180,
      typedCount: 2,
      locked: true,
      anyTargetLocked: true,
      errorOnNext: true,
      errorElapsedMs: 20,
      pulsePhaseRad: Math.PI / 2,
      reducedMotion: false,
      out,
    });

    expect(ctx.drawImageCalls).toBe(6);
    expect(out.plateContrastRatio).toBeGreaterThanOrEqual(7.0);
    expect(Math.abs(out.errorLetterNudgePx)).toBeGreaterThan(0);
    expect(Math.abs(out.errorLetterNudgePx)).toBeLessThanOrEqual(MAX_ERROR_LETTER_NUDGE_PX);

    // Reduced motion disables next-letter pulse and error nudge completely
    drawAtlasWordLabel({
      ctx,
      atlas,
      word: 'vector',
      centerX: 320,
      centerY: 180,
      typedCount: 2,
      locked: true,
      errorOnNext: true,
      errorElapsedMs: 20,
      pulsePhaseRad: Math.PI / 2,
      reducedMotion: true,
      out,
    });
    expect(out.nextScale).toBe(1);
    expect(out.errorLetterNudgePx).toBe(0);
  });

  it('resolves overlapping labels deterministically with <= 24 px vertical nudge and zero overlaps', () => {
    // Pairwise vertical collision resolved within <= 24 px vertical nudge
    const pair: LabelCollisionItem[] = [
      { id: 1, anchorX: 400, anchorY: 200, width: 96, height: 32, locked: true, resolvedX: 0, resolvedY: 0, nudgeY: 0 },
      { id: 2, anchorX: 410, anchorY: 214, width: 96, height: 32, locked: false, resolvedX: 0, resolvedY: 0, nudgeY: 0 },
    ];
    resolveLabelCollisions(pair, { viewportWidth: 1280, viewportHeight: 720 });
    expect(Math.abs(pair[0].nudgeY)).toBeLessThanOrEqual(MAX_VERTICAL_NUDGE_PX);
    expect(Math.abs(pair[1].nudgeY)).toBeLessThanOrEqual(MAX_VERTICAL_NUDGE_PX);
    expect(
      labelBoxesOverlap(
        pair[0].resolvedX,
        pair[0].resolvedY,
        pair[0].width,
        pair[0].height,
        pair[1].resolvedX,
        pair[1].resolvedY,
        pair[1].width,
        pair[1].height,
        4,
      ),
    ).toBe(false);

    // Stress test: 25 labels across 50 deterministic layouts -> 0 overlapping bounding boxes
    for (let seed = 1; seed <= 50; seed++) {
      let s = seed * 2654435761;
      const rand = () => {
        s = (s ^ (s << 13)) >>> 0;
        s = (s ^ (s >>> 17)) >>> 0;
        s = (s ^ (s << 5)) >>> 0;
        return (s >>> 0) / 4294967296;
      };

      const labels: LabelCollisionItem[] = Array.from({ length: 25 }, (_, i) => ({
        id: i + 1,
        anchorX: 80 + rand() * 1120,
        anchorY: 60 + rand() * 520,
        width: 72 + Math.floor(rand() * 56),
        height: 32,
        locked: i === 3,
        threat: rand(),
        resolvedX: 0,
        resolvedY: 0,
        nudgeY: 0,
      }));

      const count = resolveLabelCollisions(labels, { viewportWidth: 1280, viewportHeight: 720, gapPx: 4 });
      expect(count).toBe(25);

      for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
          const a = labels[i];
          const b = labels[j];
          expect(
            labelBoxesOverlap(a.resolvedX, a.resolvedY, a.width, a.height, b.resolvedX, b.resolvedY, b.width, b.height, 4),
            `seed ${seed} overlap between #${a.id} and #${b.id}`,
          ).toBe(false);
        }
      }
    }
  });

  it('supports headless fallback when Canvas2D is unavailable', () => {
    const headlessAtlas = new GlyphAtlas({ createSurface: () => null });
    expect(headlessAtlas.rasterized).toBe(false);
    const ctx = createMockDrawContext();
    const metrics = drawAtlasWordLabel({
      ctx,
      atlas: headlessAtlas,
      word: 'signal',
      centerX: 200,
      centerY: 100,
      typedCount: 1,
    });
    expect(metrics.plateContrastRatio).toBeGreaterThanOrEqual(7.0);
  });
});
