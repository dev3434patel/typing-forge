import { forwardRef, useEffect, useImperativeHandle, useRef, type MutableRefObject } from 'react';
import { GameFeelLayer, LetterShotTracker, type LockedWordGeometry } from '../engine/game-feel';
import type { ArcadeMachine } from '../engine/arcade-machine';
import type { ArcadeView, EntityKind } from '../engine/types';
import {
  IDENTITY_LAYER_TRANSFORM,
  type GameFeedbackBus,
} from '../feedback/bus';
import type { ArcadeCosmeticLoadout } from '../progression/arcade-progression';
import {
  LabelCollisionResolver,
  clampAtlasDpr,
  computeLabelFontSizePx,
  createGameGlyphAtlas,
  drawAtlasWordLabel,
  getGameFontEpoch,
  type GlyphAtlas,
  type LabelCollisionItem,
  type WordLabelMetricsOut,
} from '../theme/glyph-atlas';
import {
  GAME_THEME_TOKENS,
  NEUTRAL_SWATCHES,
  SEMANTIC_PALETTES,
  type ColorblindPreset,
} from '../theme/tokens';

export interface ArcadeSceneProps {
  readonly machine: ArcadeMachine;
  readonly viewRef: MutableRefObject<ArcadeView>;
  readonly feedbackBus: GameFeedbackBus;
  readonly draft: string;
  readonly accent: string;
  readonly reducedMotion: boolean;
  readonly focusMode: boolean;
  readonly textScale?: number;
  readonly colorblindPreset?: ColorblindPreset;
  readonly cosmetics?: ArcadeCosmeticLoadout | null;
  readonly playerProgress: number;
  readonly bossProgress: number;
}

export interface ArcadeSceneHandle {
  draw: (frameMs: number, alpha?: number) => void;
}

const TAU = Math.PI * 2;

/** Deterministic three-depth starfield for the space games (positions in 0..1 space). */
interface Star { readonly x: number; readonly y: number; readonly layer: 0 | 1 | 2; readonly size: number; readonly twinkle: number }
const STAR_LAYER_SPEED_PX_PER_MS = [0.006, 0.016, 0.034] as const;
const STAR_LAYER_ALPHA = [0.35, 0.55, 0.85] as const;
const STARFIELD: readonly Star[] = (() => {
  let seed = 0x9e3779b9;
  const next = () => {
    seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    return seed / 0x100000000;
  };
  return Array.from({ length: 96 }, (_, i) => {
    const layer = (i % 3) as 0 | 1 | 2;
    return { x: next(), y: next(), layer, size: 0.6 + layer * 0.5 + next() * 0.6, twinkle: next() * TAU };
  });
})();

function drawSpaceBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  at: number,
  accentHex: string,
  animate: boolean,
): void {
  // Two soft nebula glows in the game accent.
  ctx.save();
  for (const [cx, cy, r, a] of [[0.22, 0.28, 0.55, 0.13], [0.8, 0.12, 0.42, 0.09]] as const) {
    const g = ctx.createRadialGradient(w * cx, h * cy, 0, w * cx, h * cy, Math.max(w, h) * r);
    g.addColorStop(0, accentHex);
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  // Parallax stars drifting toward the player.
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  for (const star of STARFIELD) {
    const drift = animate ? at * STAR_LAYER_SPEED_PX_PER_MS[star.layer] : 0;
    const y = (star.y * h + drift) % h;
    const flicker = animate ? 0.75 + 0.25 * Math.sin(at * 0.004 + star.twinkle) : 1;
    ctx.globalAlpha = STAR_LAYER_ALPHA[star.layer] * flicker;
    ctx.fillRect(star.x * w, y, star.size, star.size * (animate && star.layer === 2 ? 2.2 : 1));
  }
  ctx.restore();
}
const COLLISION_SCRATCH_CAPACITY = 64;

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r = 4,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

function countGraphemePrefix(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      i++;
    }
    count++;
  }
  return count;
}

function maskPhantomWord(word: string): string {
  if (word.length <= 2) return word;
  return word.slice(0, 2) + '·'.repeat(word.length - 2);
}

/** Draw player interceptor turret in Word Invaders (cosmetic turretSkin affects silhouette accents only). */
function drawTurret(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  accentHex: string,
  plateHex: string,
  scale: number,
  firing: boolean,
  turretSkin: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (firing) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(-5, 11);
    ctx.lineTo(0, 26);
    ctx.lineTo(5, 11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Outer wing geometry
  ctx.strokeStyle = accentHex;
  ctx.fillStyle = plateHex;
  ctx.lineWidth = 1.6;
  ctx.globalAlpha = 0.92;
  ctx.beginPath();
  if (turretSkin === 'orbit-frame') {
    ctx.arc(0, 0, 16, 0, TAU);
  } else {
    ctx.moveTo(0, -18);
    ctx.lineTo(18, 12);
    ctx.lineTo(6, 8);
    ctx.lineTo(0, 12);
    ctx.lineTo(-6, 8);
    ctx.lineTo(-18, 12);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();

  // Inner core vector line
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(7, 6);
  ctx.lineTo(-7, 6);
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
}

/** Distinct vector silhouettes for all 6 Word Invaders / Key Tower enemy families (§8.1). */
function drawEnemySilhouette(
  ctx: CanvasRenderingContext2D,
  kind: EntityKind,
  x: number,
  y: number,
  plateHeight: number,
  accentHex: string,
  plateHex: string,
  locked: boolean,
  shieldHits: number,
): void {
  ctx.save();
  ctx.translate(x, Math.max(4, y - (plateHeight * 0.5 + 5)));
  ctx.strokeStyle = accentHex;
  ctx.fillStyle = plateHex;
  ctx.lineWidth = locked ? 2 : 1.5;
  ctx.globalAlpha = locked ? 0.98 : 0.8;
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = locked ? 14 : 7;

  ctx.beginPath();
  switch (kind) {
    case 'weaver':
      ctx.moveTo(-14, -4);
      ctx.lineTo(0, -12);
      ctx.lineTo(14, -4);
      ctx.lineTo(8, 4);
      ctx.lineTo(0, 0);
      ctx.lineTo(-8, 4);
      ctx.closePath();
      break;
    case 'splitter':
      ctx.moveTo(-12, -8);
      ctx.lineTo(-2, -2);
      ctx.lineTo(0, -10);
      ctx.lineTo(2, -2);
      ctx.lineTo(12, -8);
      ctx.lineTo(7, 4);
      ctx.lineTo(-7, 4);
      ctx.closePath();
      break;
    case 'tank':
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        const px = Math.cos(a) * 11;
        const py = Math.sin(a) * 7 - 2;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    case 'carrier':
      ctx.moveTo(-18, -3);
      ctx.lineTo(-10, -9);
      ctx.lineTo(10, -9);
      ctx.lineTo(18, -3);
      ctx.lineTo(12, 4);
      ctx.lineTo(-12, 4);
      ctx.closePath();
      break;
    case 'missile':
      ctx.moveTo(0, 5);
      ctx.lineTo(4, -5);
      ctx.lineTo(0, -3);
      ctx.lineTo(-4, -5);
      ctx.closePath();
      break;
    case 'boss':
      ctx.moveTo(-24, -6);
      ctx.lineTo(-12, -14);
      ctx.lineTo(12, -14);
      ctx.lineTo(24, -6);
      ctx.lineTo(18, 5);
      ctx.lineTo(-18, 5);
      ctx.closePath();
      break;
    default:
      // Standard drifter / runner chevron
      ctx.moveTo(0, 5);
      ctx.lineTo(11, -6);
      ctx.lineTo(4, -4);
      ctx.lineTo(0, -9);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-11, -6);
      ctx.closePath();
      break;
  }
  ctx.fill();
  ctx.stroke();

  if (shieldHits > 0) {
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.arc(0, -2, 15, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawRaceChassis(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  strokeHex: string,
  plateHex: string,
  primary: boolean,
  moving: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (moving) {
    ctx.strokeStyle = strokeHex;
    ctx.globalAlpha = primary ? 0.45 : 0.22;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-30, -3);
    ctx.lineTo(-19, -3);
    ctx.moveTo(-26, 3);
    ctx.lineTo(-19, 3);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = plateHex;
  ctx.strokeStyle = strokeHex;
  ctx.lineWidth = primary ? 1.8 : 1.3;
  ctx.beginPath();
  ctx.moveTo(-16, -7);
  ctx.lineTo(6, -7);
  ctx.lineTo(19, 0);
  ctx.lineTo(6, 7);
  ctx.lineTo(-16, 7);
  ctx.lineTo(-11, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cockpit canopy rib
  ctx.beginPath();
  ctx.moveTo(-5, -3.5);
  ctx.lineTo(5, 0);
  ctx.lineTo(-5, 3.5);
  ctx.stroke();
  ctx.restore();
}

/**
 * §6.1, §6.3, §7 & §14 — Vector Instrument Canvas Renderer (`ArcadeScene`)
 *
 * - DPR capped strictly at `<= 2` (`clampAtlasDpr`).
 * - World Layer (`ctx.save()`) receives `feedbackBus.worldTransform` trauma shake (`<= 8 px`, `<= 0.6 deg`)
 *   and uses additive blending strictly for shots, thrusters, and pooled explosion particles.
 * - Word Layer renders outside the shaken transform (`IDENTITY_LAYER_TRANSFORM`) via cached `GlyphAtlas`
 *   and zero-GC `LabelCollisionResolver` (`>= 16.8:1` plate contrast, zero overlapping boxes).
 */
export const ArcadeScene = forwardRef<ArcadeSceneHandle, ArcadeSceneProps>(function ArcadeScene(
  {
    machine,
    viewRef,
    feedbackBus,
    reducedMotion,
    focusMode,
    textScale = 1,
    colorblindPreset = 'none',
    cosmetics = null,
    playerProgress,
    bossProgress,
  },
  reference,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dimensionsRef = useRef({ width: 800, height: 320, dpr: 1 });
  const atlasCacheRef = useRef<{
    key: string;
    atlas: GlyphAtlas;
  } | null>(null);

  const resolverRef = useRef<LabelCollisionResolver | null>(null);
  if (!resolverRef.current) {
    resolverRef.current = new LabelCollisionResolver(COLLISION_SCRATCH_CAPACITY);
  }

  const collisionScratchRef = useRef<LabelCollisionItem[] | null>(null);
  if (!collisionScratchRef.current) {
    collisionScratchRef.current = Array.from({ length: COLLISION_SCRATCH_CAPACITY }, (_, idx) => ({
      id: idx,
      anchorX: 0,
      anchorY: 0,
      width: 64,
      height: 32,
      locked: false,
      threat: 0,
      resolvedX: 0,
      resolvedY: 0,
      nudgeY: 0,
    }));
  }

  const entityOrderRef = useRef<Int32Array | null>(null);
  if (!entityOrderRef.current) {
    entityOrderRef.current = new Int32Array(COLLISION_SCRATCH_CAPACITY);
  }

  const labelOutRef = useRef<WordLabelMetricsOut>({
    plateX: 0,
    plateY: 0,
    plateWidth: 0,
    plateHeight: 0,
    plateContrastRatio: 16,
    nextScale: 1,
    errorLetterNudgePx: 0,
  });

  const feelRef = useRef<GameFeelLayer | null>(null);
  if (!feelRef.current) feelRef.current = new GameFeelLayer();
  const shotTrackerRef = useRef<LetterShotTracker | null>(null);
  if (!shotTrackerRef.current) shotTrackerRef.current = new LetterShotTracker();

  const lastHitAtRef = useRef(-1000);
  const prevHitCountRef = useRef(0);
  const lastErrorAtRef = useRef(-1000);
  const wasErrorRef = useRef(false);

  const suppressed = reducedMotion || focusMode;

  useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const resize = () => {
      const width = Math.max(1, element.clientWidth);
      const height = Math.max(1, element.clientHeight);
      const dpr = clampAtlasDpr(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
      dimensionsRef.current = { width, height, dpr };
      element.width = Math.round(width * dpr);
      element.height = Math.round(height * dpr);
      element.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    return () => observer.disconnect();
  }, [machine]);

  useImperativeHandle(
    reference,
    () => ({
      draw(frameMs: number, alpha = 1) {
        const element = canvasRef.current;
        const ctx = element?.getContext('2d');
        if (!ctx) return;

        const { width: w, height: h, dpr } = dimensionsRef.current;
        const game = machine.options.gameId;
        const theme = GAME_THEME_TOKENS[game];
        const semantic = SEMANTIC_PALETTES[colorblindPreset];
        const view = viewRef.current;
        const at = machine.elapsedMs;
        const interpAlpha = suppressed || machine.phase !== 'playing' ? 1 : Math.max(0, Math.min(1, alpha));

        let hitThisFrame = false;
        if (prevHitCountRef.current !== machine.hitCount) {
          hitThisFrame = machine.hitCount > prevHitCountRef.current;
          prevHitCountRef.current = machine.hitCount;
          lastHitAtRef.current = at;
        }

        // Per-letter game feel: keep in step with the motion settings, and pause with the game.
        const feel = feelRef.current!;
        feel.reducedMotion = suppressed || feedbackBus.reducedMotion;
        feel.effectsIntensity = feedbackBus.effectsIntensity;
        if (!feel.enabled) feel.clear();
        else if (machine.phase === 'playing') feel.update(frameMs);
        if (machine.incorrectKey && !wasErrorRef.current) {
          lastErrorAtRef.current = at;
        }
        wasErrorRef.current = machine.incorrectKey;

        const mobile = w < 768;
        const effectiveScale = game === 'lava-rise' && h < 180 ? Math.min(textScale, 1.15) : textScale;
        const fontSizePx = computeLabelFontSizePx(h, {
          textScale: effectiveScale,
          mobile,
          referenceHeightPx: 360,
        });

        const atlasKey = `${game}:${fontSizePx}:${dpr}:${colorblindPreset}:${getGameFontEpoch()}`;
        let atlas = atlasCacheRef.current?.key === atlasKey ? atlasCacheRef.current.atlas : null;
        if (!atlas) {
          atlas = createGameGlyphAtlas(game, { fontSizePx, dpr, colorblindPreset });
          atlasCacheRef.current = { key: atlasKey, atlas };
        }

        // Clear & paint base near-black world surface
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = theme.worldBgHex;
        ctx.fillRect(0, 0, w, h);

        // ===================================================================
        // LAYER 1: WORLD GEOMETRY LAYER (Receives world-only trauma shake)
        // ===================================================================
        ctx.save();
        const wt = suppressed ? IDENTITY_LAYER_TRANSFORM : feedbackBus.worldTransform;
        if (wt.offsetX !== 0 || wt.offsetY !== 0 || wt.rotationRad !== 0) {
          ctx.translate(w * 0.5 + wt.offsetX, h * 0.5 + wt.offsetY);
          ctx.rotate(wt.rotationRad);
          ctx.translate(-w * 0.5, -h * 0.5);
        }

        if (game === 'word-invaders' || game === 'boss-duel') {
          drawSpaceBackdrop(ctx, w, h, at, theme.accentHex, !suppressed && machine.hasStarted);
        } else {
          // Subtle single-hue parallax reference lines (static under reducedMotion/focusMode)
          const scrollPhase = suppressed || !machine.hasStarted ? 0 : (at * 0.028) % 36;
          ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
          ctx.lineWidth = 1;
          ctx.globalAlpha = focusMode ? 0.25 : 0.5;
          for (let gy = (scrollPhase % 36) - 36; gy < h; gy += 36) {
            if (gy < 0) continue;
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(w, gy);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;

        const firing = !suppressed && machine.hasStarted && machine.phase === 'playing' && at - lastHitAtRef.current < 110;
        const turretSkin = cosmetics?.turretSkin ?? 'vector-classic';
        const plateBorderHex =
          cosmetics?.labelPlateStyle === 'outline-keycap'
            ? theme.accentHex
            : NEUTRAL_SWATCHES.step2.hex;

        if (game === 'word-invaders' || game === 'key-tower') {
          // Perspective horizon + perimeter rule
          ctx.strokeStyle = theme.accentHex;
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.16;
          for (let i = -3; i <= 3; i++) {
            ctx.beginPath();
            ctx.moveTo(w * 0.5 + (i * w) / 12, h * 0.68);
            ctx.lineTo(w * 0.5 + (i * w) / 3, h);
            ctx.stroke();
          }
          ctx.globalAlpha = 0.38;
          ctx.beginPath();
          ctx.moveTo(0, h - 32);
          ctx.lineTo(w, h - 32);
          ctx.stroke();
          ctx.globalAlpha = 1;

          if (game === 'word-invaders') {
            // Engine glow under the ship.
            const engine = ctx.createRadialGradient(w * 0.5, h - 12, 0, w * 0.5, h - 12, 34);
            engine.addColorStop(0, theme.accentHex);
            engine.addColorStop(1, 'transparent');
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = suppressed ? 0.35 : 0.45 + 0.15 * Math.sin(at * 0.02);
            ctx.fillStyle = engine;
            ctx.fillRect(w * 0.5 - 34, h - 46, 68, 46);
            ctx.restore();
            drawTurret(
              ctx,
              w * 0.5,
              h - 26,
              theme.accentHex,
              NEUTRAL_SWATCHES.step1.hex,
              h < 200 ? 0.72 : 0.94,
              firing,
              turretSkin,
            );
          } else {
            // Key Tower 3-lane bastion corridors + labeled turrets
            for (let lane = 1; lane < 3; lane++) {
              const boundaryX = (lane / 3) * w;
              ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
              ctx.globalAlpha = 0.7;
              ctx.setLineDash([5, 7]);
              ctx.beginPath();
              ctx.moveTo(boundaryX, 12);
              ctx.lineTo(boundaryX, h - 32);
              ctx.stroke();
              ctx.setLineDash([]);
            }
            for (let lane = 0; lane < 3; lane++) {
              const lx = ((lane + 0.5) / 3) * w;
              const level = machine.towers[lane] ?? 0;
              ctx.strokeStyle = theme.accentHex;
              ctx.globalAlpha = 0.2;
              ctx.beginPath();
              ctx.moveTo(lx, 18);
              ctx.lineTo(lx, h - 42);
              ctx.stroke();
              ctx.globalAlpha = 1;

              ctx.fillStyle = NEUTRAL_SWATCHES.step1.hex;
              ctx.strokeStyle = level > 0 ? theme.accentHex : NEUTRAL_SWATCHES.step3.hex;
              ctx.lineWidth = level > 0 ? 1.7 : 1.2;
              drawRoundRect(ctx, lx - 28, h - 31 - level * 3, 56, 25 + level * 3, 4);
              ctx.fill();
              ctx.stroke();

              ctx.strokeStyle = theme.accentHex;
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.moveTo(lx, h - 31 - level * 3);
              ctx.lineTo(lx, h - 43 - level * 3);
              ctx.stroke();
              ctx.lineWidth = 1;

              ctx.fillStyle = level > 0 ? theme.accentHex : NEUTRAL_SWATCHES.step3.hex;
              ctx.font = '600 9px "JetBrains Mono Variable", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`L${lane + 1}·V${level}`, lx, h - 18);
            }
          }
        }

        if (game === 'snake-words') {
          const cellSize = Math.min(w - 36, h - 28) / 12;
          const boardSize = cellSize * 12;
          const boardLeft = (w - boardSize) * 0.5;
          const boardTop = Math.max(10, (h - boardSize) * 0.5);

          // Crisp outer perimeter frame + corner reticles
          ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.65;
          for (let i = 0; i <= 12; i++) {
            ctx.beginPath();
            ctx.moveTo(boardLeft + i * cellSize, boardTop);
            ctx.lineTo(boardLeft + i * cellSize, boardTop + boardSize);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(boardLeft, boardTop + i * cellSize);
            ctx.lineTo(boardLeft + boardSize, boardTop + i * cellSize);
            ctx.stroke();
          }
          ctx.globalAlpha = 0.85;
          ctx.strokeStyle = theme.accentHex;
          ctx.lineWidth = 1.4;
          ctx.strokeRect(boardLeft, boardTop, boardSize, boardSize);
          ctx.globalAlpha = 1;

          // Subtle vector spine connecting adjacent snake segments
          if (machine.snake.length > 1) {
            ctx.strokeStyle = theme.accentHex;
            ctx.lineWidth = 2;
            ctx.globalAlpha = 0.45;
            ctx.beginPath();
            for (let s = 0; s < machine.snake.length; s++) {
              const seg = machine.snake[s];
              const cx = boardLeft + (seg.x + 0.5) * cellSize;
              const cy = boardTop + (seg.y + 0.5) * cellSize;
              if (s === 0) ctx.moveTo(cx, cy);
              else if (
                Math.abs(seg.x - machine.snake[s - 1].x) + Math.abs(seg.y - machine.snake[s - 1].y) === 1
              ) {
                ctx.lineTo(cx, cy);
              } else {
                ctx.moveTo(cx, cy);
              }
            }
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          for (let s = 0; s < machine.snake.length; s++) {
            const seg = machine.snake[s];
            ctx.fillStyle = s === 0 ? theme.accentHex : NEUTRAL_SWATCHES.step1.hex;
            ctx.strokeStyle = theme.accentHex;
            ctx.lineWidth = s === 0 ? 1.8 : 1.2;
            ctx.globalAlpha = s === 0 ? 1 : Math.max(0.4, 0.92 - s * 0.03);
            drawRoundRect(
              ctx,
              boardLeft + seg.x * cellSize + 2,
              boardTop + seg.y * cellSize + 2,
              Math.max(3, cellSize - 4),
              Math.max(3, cellSize - 4),
              3,
            );
            ctx.fill();
            ctx.stroke();

            // Heading chevron inside head segment
            if (s === 0 && cellSize >= 14) {
              const hx = boardLeft + (seg.x + 0.5) * cellSize;
              const hy = boardTop + (seg.y + 0.5) * cellSize;
              const d = cellSize * 0.2;
              ctx.strokeStyle = NEUTRAL_SWATCHES.step0.hex;
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              if (machine.direction === 'up') {
                ctx.moveTo(hx - d, hy + d * 0.5);
                ctx.lineTo(hx, hy - d * 0.7);
                ctx.lineTo(hx + d, hy + d * 0.5);
              } else if (machine.direction === 'down') {
                ctx.moveTo(hx - d, hy - d * 0.5);
                ctx.lineTo(hx, hy + d * 0.7);
                ctx.lineTo(hx + d, hy - d * 0.5);
              } else if (machine.direction === 'left') {
                ctx.moveTo(hx + d * 0.5, hy - d);
                ctx.lineTo(hx - d * 0.7, hy);
                ctx.lineTo(hx + d * 0.5, hy + d);
              } else {
                ctx.moveTo(hx - d * 0.5, hy - d);
                ctx.lineTo(hx + d * 0.7, hy);
                ctx.lineTo(hx - d * 0.5, hy + d);
              }
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;

          const orb = view.snakeOrb ?? machine.snakeFood;
          const fx = boardLeft + (orb.x + 0.5) * cellSize;
          const fy = boardTop + (orb.y + 0.5) * cellSize;
          // Crosshair ticks around beacon orb
          ctx.strokeStyle = theme.accentHex;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 1;
          const cr = Math.max(6, cellSize * 0.62);
          ctx.beginPath();
          ctx.moveTo(fx - cr, fy);
          ctx.lineTo(fx + cr, fy);
          ctx.moveTo(fx, fy - cr);
          ctx.lineTo(fx, fy + cr);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(fx, fy, Math.max(4, cellSize * 0.4), 0, TAU);
          ctx.stroke();
          ctx.fillStyle = theme.accentHex;
          ctx.beginPath();
          ctx.arc(fx, fy, Math.max(2, cellSize * 0.18), 0, TAU);
          ctx.fill();
        }

        if (game === 'lava-rise') {
          // Shaft walls + altitude gauge ticks along left/right rails
          ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
          ctx.lineWidth = 1.2;
          ctx.globalAlpha = 0.75;
          ctx.beginPath();
          ctx.moveTo(28, 0);
          ctx.lineTo(28, h);
          ctx.moveTo(w - 28, 0);
          ctx.lineTo(w - 28, h);
          ctx.stroke();
          if (h >= 220) {
            ctx.font = '500 9px "JetBrains Mono Variable", monospace';
            ctx.fillStyle = NEUTRAL_SWATCHES.step3.hex;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            for (let tick = 1; tick <= 4; tick++) {
              const ty = h * (1 - tick * 0.2);
              ctx.beginPath();
              ctx.moveTo(22, ty);
              ctx.lineTo(34, ty);
              ctx.moveTo(w - 34, ty);
              ctx.lineTo(w - 22, ty);
              ctx.stroke();
              ctx.fillText(`+${(view.platforms + tick) * 10}m`, 38, ty);
            }
          }
          ctx.globalAlpha = 1;

          const lavaY = Math.max(24, h * (1 - Math.max(0, Math.min(0.92, machine.lava))));
          ctx.fillStyle = theme.accentHex;
          ctx.globalAlpha = 0.15;
          ctx.fillRect(0, lavaY, w, h - lavaY);
          ctx.globalAlpha = 0.94;
          ctx.strokeStyle = theme.accentHex;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, lavaY);
          for (let lx = 0; lx <= w; lx += 14) {
            const wave = Math.sin(lx / 24 + (suppressed ? 0 : at / 750)) * 2.5;
            ctx.lineTo(lx, lavaY + wave);
          }
          ctx.stroke();
          ctx.globalAlpha = 1;

          // Heat shield buffer rule above thermal surface
          const shield = Math.max(0, Math.min(1, view.heatShield ?? 0));
          if (shield > 0) {
            ctx.strokeStyle = semantic.correct.hex;
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(w * 0.1, lavaY - 6);
            ctx.lineTo(w * 0.1 + w * 0.8 * shield, lavaY - 6);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }

        if (game === 'rhythm-typing') {
          const beatMs = 60000 / machine.bpm;
          const beat = ((at % beatMs) + beatMs) % beatMs / beatMs;
          const staveY = h * 0.74;

          // Vertical approach lane guiding descending words directly into receptor
          const laneHalfW = Math.min(130, w * 0.2);
          ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.7;
          ctx.beginPath();
          ctx.moveTo(w * 0.5 - laneHalfW, 12);
          ctx.lineTo(w * 0.5 - laneHalfW, staveY);
          ctx.moveTo(w * 0.5 + laneHalfW, 12);
          ctx.lineTo(w * 0.5 + laneHalfW, staveY);
          ctx.stroke();
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.moveTo(w * 0.5, 12);
          ctx.lineTo(w * 0.5, staveY - 26);
          ctx.stroke();
          ctx.setLineDash([]);

          // Stave horizon + timing window brackets
          ctx.strokeStyle = theme.accentHex;
          ctx.globalAlpha = 0.42;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(24, staveY);
          ctx.lineTo(w - 24, staveY);
          ctx.stroke();

          const spacing = Math.min(72, (w - 60) / 6);
          for (let i = -3; i <= 3; i++) {
            const sx = w * 0.5 + (i - (suppressed ? 0 : beat - 0.5)) * spacing;
            ctx.strokeStyle = i === 0 ? theme.accentHex : NEUTRAL_SWATCHES.step3.hex;
            ctx.globalAlpha = i === 0 ? 0.92 : 0.36;
            ctx.lineWidth = i === 0 ? 2 : 1.3;
            ctx.beginPath();
            ctx.moveTo(sx, staveY - (i === 0 ? 14 : 9));
            ctx.lineTo(sx, staveY + (i === 0 ? 14 : 9));
            ctx.stroke();
          }

          ctx.globalAlpha = 1;
          ctx.strokeStyle = theme.accentHex;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(w * 0.5, staveY, 22, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(w * 0.5, staveY, 12, 0, TAU);
          ctx.stroke();

          if (!suppressed) {
            ctx.globalAlpha = (1 - beat) * 0.55;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(w * 0.5, staveY, 22 + beat * 18, 0, TAU);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }

        if (game === 'ghost-gp') {
          const compact = h < 230;
          const tracks = machine.visualTracks;
          const rows = Math.max(1, tracks.length);
          const roadTop = compact ? 14 : 28;
          const targetRowH = compact ? 28 : Math.min(54, Math.max(36, Math.floor((h - 118) / rows)));
          const roadHeight = Math.min(h - (compact ? 60 : 104), rows * targetRowH);
          const rowH = roadHeight / rows;
          const startX = compact ? 108 : 116;
          const spanX = Math.max(40, w - startX - 38);

          // Sector distance markers (25%, 50%, 75%)
          if (!compact) {
            ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
            ctx.fillStyle = NEUTRAL_SWATCHES.step3.hex;
            ctx.font = '500 9px "JetBrains Mono Variable", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            for (const frac of [0.25, 0.5, 0.75]) {
              const mx = startX + spanX * frac;
              ctx.globalAlpha = 0.45;
              ctx.beginPath();
              ctx.moveTo(mx, roadTop - 4);
              ctx.lineTo(mx, roadTop + roadHeight);
              ctx.stroke();
              ctx.globalAlpha = 0.75;
              ctx.fillText(`S${frac * 4}`, mx, roadTop - 6);
            }
            ctx.globalAlpha = 1;
          }

          // Asphalt band with a soft vertical sheen
          const asphalt = ctx.createLinearGradient(0, roadTop, 0, roadTop + roadHeight);
          asphalt.addColorStop(0, 'rgba(255,255,255,0.035)');
          asphalt.addColorStop(0.5, 'rgba(255,255,255,0.012)');
          asphalt.addColorStop(1, 'rgba(255,255,255,0.035)');
          ctx.fillStyle = asphalt;
          ctx.fillRect(startX - 14, roadTop, w - 26 - (startX - 14), roadHeight);

          // Top & bottom rumble-strip kerbs; they scroll as you gain ground.
          const kerbScroll = suppressed ? 0 : (playerProgress * spanX * 3) % 24;
          ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(14, roadTop);
          ctx.lineTo(w - 17, roadTop);
          ctx.moveTo(14, roadTop + roadHeight);
          ctx.lineTo(w - 17, roadTop + roadHeight);
          ctx.stroke();
          if (!compact) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(startX - 14, roadTop - 4, w - 26 - (startX - 14), roadHeight + 8);
            ctx.clip();
            for (let kx = startX - 14 - 24 - kerbScroll; kx < w - 26; kx += 24) {
              ctx.fillStyle = theme.accentHex;
              ctx.globalAlpha = 0.5;
              ctx.fillRect(kx, roadTop - 3, 12, 3);
              ctx.fillRect(kx, roadTop + roadHeight, 12, 3);
              ctx.fillStyle = NEUTRAL_SWATCHES.step4.hex;
              ctx.globalAlpha = 0.35;
              ctx.fillRect(kx + 12, roadTop - 3, 12, 3);
              ctx.fillRect(kx + 12, roadTop + roadHeight, 12, 3);
            }
            ctx.restore();
            ctx.globalAlpha = 1;
          }

          // Live race order, so you always know where you stand.
          const playerTrackProgress = tracks[0]?.progress ?? 0;
          const position = 1 + tracks.slice(1).filter((t) => t.progress > playerTrackProgress).length;

          for (let lane = 0; lane < rows; lane++) {
            const track = tracks[lane];
            const ty = roadTop + (lane + 0.5) * rowH;
            ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
            ctx.lineWidth = 1;
            ctx.setLineDash([6, 6]);
            ctx.lineDashOffset = kerbScroll;
            ctx.beginPath();
            ctx.moveTo(startX - 14, ty);
            ctx.lineTo(w - 26, ty);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.lineDashOffset = 0;

            const cx = startX + Math.max(0, Math.min(1, track.progress)) * spanX;
            if (lane === 0 && !suppressed) {
              // Headlight / slipstream glow under the player's car
              const glow = ctx.createRadialGradient(cx + 6, ty, 2, cx + 6, ty, 34);
              glow.addColorStop(0, theme.accentHex + '55');
              glow.addColorStop(1, theme.accentHex + '00');
              ctx.fillStyle = glow;
              ctx.fillRect(cx - 30, ty - 34, 70, 68);
            }
            ctx.globalAlpha = track.ghost ? 0.68 : lane === 0 ? 1 : 0.76;
            drawRaceChassis(
              ctx,
              cx,
              ty,
              lane === 0 ? theme.accentHex : track.ghost ? semantic.correct.hex : NEUTRAL_SWATCHES.step4.hex,
              NEUTRAL_SWATCHES.step1.hex,
              lane === 0,
              !suppressed && machine.hasStarted && track.progress > 0,
            );
            ctx.globalAlpha = 1;
            ctx.font = `600 ${compact ? 9 : 10}px Inter, sans-serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = lane === 0 ? theme.accentHex : NEUTRAL_SWATCHES.step3.hex;
            ctx.fillText(lane === 0 && !compact ? `${track.name}  P${position}/${rows}` : track.name, 14, ty);
          }

          // Chequered finish line
          const cell = 5;
          for (let row = 0; row * cell < roadHeight; row++) {
            for (let col = 0; col < 2; col++) {
              ctx.fillStyle = (row + col) % 2 === 0 ? NEUTRAL_SWATCHES.step4.hex : NEUTRAL_SWATCHES.step1.hex;
              ctx.globalAlpha = 0.75;
              ctx.fillRect(w - 27 + col * cell, roadTop + row * cell, cell, Math.min(cell, roadHeight - row * cell));
            }
          }
          ctx.globalAlpha = 1;
        }

        if (game === 'daily-gauntlet') {
          const railY = h * 0.66;
          const nodes = 6;
          const gap = Math.min(108, (w - 88) / (nodes - 1));
          const left = (w - gap * (nodes - 1)) * 0.5;
          const totalSpan = gap * (nodes - 1);

          // Decorative precision frame brackets around active gauntlet target zone
          if (h >= 220) {
            const frameW = Math.min(w - 80, 460);
            const fx = (w - frameW) * 0.5;
            const fy = h * 0.18;
            const fh = h * 0.34;
            const c = 12;
            ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(fx, fy + c); ctx.lineTo(fx, fy); ctx.lineTo(fx + c, fy);
            ctx.moveTo(fx + frameW - c, fy); ctx.lineTo(fx + frameW, fy); ctx.lineTo(fx + frameW, fy + c);
            ctx.moveTo(fx, fy + fh - c); ctx.lineTo(fx, fy + fh); ctx.lineTo(fx + c, fy + fh);
            ctx.moveTo(fx + frameW - c, fy + fh); ctx.lineTo(fx + frameW, fy + fh); ctx.lineTo(fx + frameW, fy + fh - c);
            ctx.stroke();
          }

          // 3 stage zone dividers above rail
          const stageLabels = ['01 ACCURACY', '02 SPEED', '03 SURVIVAL'];
          const stageNum = playerProgress < 0.34 ? 1 : playerProgress < 0.67 ? 2 : 3;
          if (h >= 200) {
            ctx.font = '600 9px "JetBrains Mono Variable", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            for (let s = 0; s < 3; s++) {
              const sx = left + ((s + 0.5) / 3) * totalSpan;
              ctx.fillStyle = stageNum === s + 1 ? theme.accentHex : NEUTRAL_SWATCHES.step3.hex;
              ctx.fillText(stageLabels[s], sx, railY - 14);
            }
          }

          ctx.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.moveTo(left, railY);
          ctx.lineTo(left + totalSpan, railY);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = theme.accentHex;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(left, railY);
          ctx.lineTo(left + totalSpan * Math.max(0, Math.min(1, playerProgress)), railY);
          ctx.stroke();

          for (let i = 0; i < nodes; i++) {
            const nx = left + i * gap;
            const reached = playerProgress >= i / (nodes - 1);
            ctx.fillStyle = reached ? theme.accentHex : NEUTRAL_SWATCHES.step1.hex;
            ctx.strokeStyle = reached ? theme.accentHex : NEUTRAL_SWATCHES.step3.hex;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(nx, railY, reached ? 6 : 4.5, 0, TAU);
            ctx.fill();
            ctx.stroke();
          }

          const stageName = stageNum === 1 ? 'ACCURACY' : stageNum === 2 ? 'SPEED' : 'SURVIVAL';
          ctx.fillStyle = NEUTRAL_SWATCHES.step3.hex;
          ctx.font = '600 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            `STAGE ${stageNum}/3 · ${stageName} · ${Math.round(playerProgress * 100)}%`,
            w * 0.5,
            Math.min(h - 14, railY + 24),
          );
        }

        if (game === 'boss-duel') {
          const bx = w * 0.5;
          const by = Math.max(34, h * 0.27) + (suppressed ? 0 : Math.sin(at * 0.0026) * 4);
          const r = Math.min(40, h * 0.14);

          // Reactor aura: breathes slowly, flares while the boss is ahead of the player.
          const bossAhead = view ? view.bossProgress > view.playerProgress : false;
          const aura = ctx.createRadialGradient(bx, by, r * 0.4, bx, by, r * 3.2);
          aura.addColorStop(0, theme.accentHex);
          aura.addColorStop(1, 'transparent');
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = (bossAhead ? 0.32 : 0.18) + (suppressed ? 0 : 0.06 * Math.sin(at * 0.004));
          ctx.fillStyle = aura;
          ctx.fillRect(bx - r * 3.2, by - r * 3.2, r * 6.4, r * 6.4);
          ctx.restore();

          // Flank sentinel wing pylons
          ctx.strokeStyle = theme.accentHex;
          ctx.fillStyle = NEUTRAL_SWATCHES.step1.hex;
          ctx.lineWidth = 1.4;
          ctx.globalAlpha = 0.72;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(bx + side * (r + 8), by - r * 0.45);
            ctx.lineTo(bx + side * (r * 2.1), by - r * 0.15);
            ctx.lineTo(bx + side * (r * 1.75), by + r * 0.45);
            ctx.lineTo(bx + side * (r + 8), by + r * 0.25);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.globalAlpha = 1;

          // Outer armored sentinel hexagon
          ctx.fillStyle = NEUTRAL_SWATCHES.step1.hex;
          ctx.strokeStyle = theme.accentHex;
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * TAU) / 6 - Math.PI / 2;
            const px = bx + Math.cos(a) * r;
            const py = by + Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Inner diamond reactor + reticle core
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(bx, by - r * 0.55);
          ctx.lineTo(bx + r * 0.55, by);
          ctx.lineTo(bx, by + r * 0.55);
          ctx.lineTo(bx - r * 0.55, by);
          ctx.closePath();
          ctx.stroke();
          ctx.fillStyle = theme.accentHex;
          ctx.beginPath();
          ctx.arc(bx, by, 3.5, 0, TAU);
          ctx.fill();

          for (let i = 0; i < 2; i++) {
            const prog = Math.max(0, Math.min(1, i === 0 ? playerProgress : bossProgress));
            const barX = w * 0.16;
            const barY = h - (h < 180 ? 30 : 42) + i * 15;
            const barW = w * 0.68;
            ctx.fillStyle = NEUTRAL_SWATCHES.step2.hex;
            ctx.fillRect(barX, barY, barW, 6);
            ctx.fillStyle = i === 0 ? semantic.correct.hex : theme.accentHex;
            ctx.fillRect(barX, barY, Math.max(3, barW * prog), 6);
            ctx.font = '600 9px "JetBrains Mono Variable", monospace';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText(i === 0 ? 'YOU' : 'BOSS', barX - 8, barY + 3);
            ctx.textAlign = 'left';
            ctx.fillStyle = NEUTRAL_SWATCHES.step3.hex;
            ctx.fillText(`${Math.round(prog * 100)}%`, barX + barW + 8, barY + 3);
          }
        }

        // Expanding kill rings
        if (!suppressed) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < feedbackBus.shockwaves.length; i++) {
            const ring = feedbackBus.shockwaves[i];
            if (!ring.active) continue;
            const t = Math.min(1, ring.ageMs / ring.lifeMs);
            const eased = 1 - (1 - t) * (1 - t);
            ctx.globalAlpha = (1 - t) * 0.7;
            ctx.strokeStyle = ring.colorHex;
            ctx.lineWidth = 2.5 * (1 - t) + 0.5;
            ctx.beginPath();
            ctx.arc(ring.x, ring.y, 4 + ring.maxRadiusPx * eased, 0, TAU);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Pooled additive explosion particles (strictly additive 'lighter' per §6.1 & §7)
        if (!suppressed && feedbackBus.activeParticleCount > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < feedbackBus.particles.length; i++) {
            const p = feedbackBus.particles[i];
            if (!p.active) continue;
            const lifeLeft = Math.max(0, 1 - p.ageMs / p.lifeMs);
            ctx.globalAlpha = lifeLeft * 0.8;
            ctx.fillStyle = p.colorHex;
            ctx.fillRect(p.x - p.sizePx * 0.5, p.y - p.sizePx * 0.5, p.sizePx, p.sizePx);
          }
          ctx.restore();
        } else if (reducedMotion) {
          // Static flash-free burst markers in reduced-motion mode (§6.5 & §7)
          for (let i = 0; i < feedbackBus.staticMarkers.length; i++) {
            const m = feedbackBus.staticMarkers[i];
            if (!m.active) continue;
            ctx.strokeStyle = theme.accentHex;
            ctx.lineWidth = 1.5;
            ctx.globalAlpha = 0.85;
            ctx.beginPath();
            ctx.arc(m.x, m.y, 9, 0, TAU);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }

        // Stray keystroke spark at cannon (§4.3 & §7)
        if (!suppressed && machine.hasStarted && machine.phase === 'playing' && at - machine.lastStrayAt < 140) {
          const sx = w * 0.5;
          const sy = h - 40;
          ctx.strokeStyle = semantic.error.hex;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx - 5, sy - 5);
          ctx.lineTo(sx + 5, sy + 5);
          ctx.moveTo(sx + 5, sy - 5);
          ctx.lineTo(sx - 5, sy + 5);
          ctx.stroke();
        }

        ctx.restore();
        // ===================================================================
        // END OF LAYER 1 (World shake restored to identity!)
        // ===================================================================

        // ===================================================================
        // LAYER 2: UNSHAKEN WORD LABELS & TELEMETRY (IDENTITY_LAYER_TRANSFORM)
        // ===================================================================
        const scratch = collisionScratchRef.current!;
        const entityOrder = entityOrderRef.current!;
        const padX = 12;
        const padY = 7;
        const plateHeight = atlas.fontSizePx + padY * 2 + 4;
        const pulsePhaseRad = suppressed ? 0 : at * 0.008;
        const errorElapsedMs = machine.incorrectKey ? Math.max(0, Math.min(160, at - lastErrorAtRef.current)) : 0;

        let activeItemCount = 0;
        let lockedTargetX = w * 0.5;
        let lockedTargetY = h * 0.4;
        let lockedTargetLane = 1;
        let lockedGeometry: LockedWordGeometry | null = null;
        const isDefense = game === 'word-invaders' || game === 'key-tower';

        if (game === 'lava-rise') {
          // §8.7: Render current ledge word + next 3 upcoming words (`upcomingWords`) clearly even at 844×390!
          const currentEntity = machine.pool.slots.find((e) => e.active);
          const upcoming = view.upcomingWords ?? [];
          const wordsToShow: string[] = [];
          if (currentEntity) wordsToShow.push(currentEntity.word);
          for (let u = 0; u < upcoming.length && wordsToShow.length < 4; u++) {
            if (upcoming[u]) wordsToShow.push(upcoming[u]);
          }

          const totalLedges = wordsToShow.length;
          for (let idx = 0; idx < totalLedges && activeItemCount < scratch.length; idx++) {
            const word = wordsToShow[idx];
            const boxW = Math.max(32, word.length * atlas.glyphAdvanceCss + padX * 2);
            // Horizontal + ascending staircase keeps all 4 labels separated even at h=142 (844×390)
            const stationX =
              h < 190
                ? w * (0.17 + idx * 0.22)
                : w * (idx % 2 === 0 ? 0.34 : 0.66);
            const stationY =
              h < 190
                ? h * (0.74 - idx * 0.17)
                : h * (0.76 - idx * 0.18);

            const item = scratch[activeItemCount];
            item.id = idx + 1;
            item.anchorX = stationX;
            item.anchorY = stationY;
            item.width = boxW;
            item.height = plateHeight;
            item.locked = idx === 0 && machine.lockedId !== null;
            item.threat = 100 - idx * 10;
            entityOrder[activeItemCount] = idx;
            activeItemCount++;
          }

          resolverRef.current!.resolve(
            scratch,
            {
              viewportWidth: w,
              viewportHeight: Math.max(64, h - 10),
              maxVerticalNudgePx: 24,
              gapPx: 4,
              marginPx: 6,
            },
            activeItemCount,
          );

          if (activeItemCount > 1) {
            ctx.strokeStyle = theme.accentHex;
            ctx.lineWidth = 1.1;
            ctx.globalAlpha = 0.26;
            ctx.setLineDash([4, 6]);
            ctx.beginPath();
            for (let idx = 0; idx < activeItemCount; idx++) {
              const pt = scratch[idx];
              if (idx === 0) ctx.moveTo(pt.resolvedX, pt.resolvedY);
              else ctx.lineTo(pt.resolvedX, pt.resolvedY);
            }
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
          }

          for (let idx = 0; idx < activeItemCount; idx++) {
            const item = scratch[idx];
            const word = wordsToShow[idx];
            const isPrimary = idx === 0;
            const savedLen = isPrimary ? (currentEntity?.typedProgress ?? 0) : 0;
            const draftLen = isPrimary && machine.lockedId !== null ? countGraphemePrefix(machine.bridge.draft) : 0;
            const typedCount = Math.min(word.length, savedLen + draftLen);

            // Structural ledge bar + support struts beneath word plate
            const ledgeY = item.resolvedY + plateHeight * 0.5 + 4;
            const halfW = item.width * 0.52;
            ctx.strokeStyle = isPrimary ? theme.accentHex : NEUTRAL_SWATCHES.step3.hex;
            ctx.lineWidth = isPrimary ? 2.2 : 1.4;
            ctx.globalAlpha = isPrimary ? 0.92 : 0.55;
            ctx.beginPath();
            ctx.moveTo(item.resolvedX - halfW, ledgeY);
            ctx.lineTo(item.resolvedX + halfW, ledgeY);
            ctx.moveTo(item.resolvedX - halfW + 6, ledgeY);
            ctx.lineTo(item.resolvedX - halfW + 14, ledgeY + 6);
            ctx.moveTo(item.resolvedX + halfW - 6, ledgeY);
            ctx.lineTo(item.resolvedX + halfW - 14, ledgeY + 6);
            ctx.stroke();

            // Climber vector indicator perched beside active ledge
            if (isPrimary && h >= 190) {
              const cx = item.resolvedX - halfW - 10;
              const cy = item.resolvedY;
              ctx.fillStyle = theme.accentHex;
              ctx.beginPath();
              ctx.moveTo(cx, cy - 6);
              ctx.lineTo(cx + 5, cy);
              ctx.lineTo(cx, cy + 6);
              ctx.lineTo(cx - 5, cy);
              ctx.closePath();
              ctx.fill();
            }
            ctx.globalAlpha = 1;

            if (isPrimary && machine.lockedId !== null && currentEntity) {
              lockedGeometry = {
                id: currentEntity.id,
                word,
                typed: typedCount,
                savedTyped: Math.min(word.length, savedLen),
                startX: item.resolvedX - (word.length * atlas.glyphAdvanceCss) * 0.5,
                centerY: item.resolvedY,
                advance: atlas.glyphAdvanceCss,
              };
            }

            drawAtlasWordLabel({
              ctx,
              atlas,
              word,
              centerX: item.resolvedX,
              centerY: item.resolvedY,
              typedCount,
              typedAlpha: isPrimary && machine.lockedId !== null && feel.enabled ? 0.28 : undefined,
              locked: isPrimary && machine.lockedId !== null,
              anyTargetLocked: !isPrimary,
              errorOnNext: isPrimary && machine.lockedId !== null && machine.incorrectKey,
              errorElapsedMs,
              pulsePhaseRad,
              reducedMotion: suppressed,
              plateHex: NEUTRAL_SWATCHES.step1.hex,
              plateAlpha: theme.plateAlpha,
              worldBgHex: theme.worldBgHex,
              borderHex: plateBorderHex,
              out: labelOutRef.current,
            });
          }
        } else if (game === 'snake-words') {
          // §8.6: Food orb word label ALWAYS rendered on top of the board and clear of snake segments!
          const orb = view.snakeOrb ?? machine.snakeFood;
          const activeEntity = machine.pool.slots.find((e) => e.active);
          const word = activeEntity?.word ?? orb.word;
          if (word) {
            const cellSize = Math.min(w - 28, h - 24) / 12;
            const boardLeft = (w - cellSize * 12) * 0.5;
            const boardTop = Math.max(8, (h - cellSize * 12) * 0.5);
            const fx = boardLeft + (orb.x + 0.5) * cellSize;
            const fy = boardTop + (orb.y + 0.5) * cellSize;
            const boxW = Math.max(32, word.length * atlas.glyphAdvanceCss + padX * 2);

            // Pick above or below the orb to stay clear of snake segments
            let candidateY = fy - cellSize * 0.65 - plateHeight * 0.5;
            if (candidateY < plateHeight * 0.5 + 6) {
              candidateY = fy + cellSize * 0.65 + plateHeight * 0.5;
            }
            for (let s = 0; s < machine.snake.length; s++) {
              const segX = boardLeft + (machine.snake[s].x + 0.5) * cellSize;
              const segY = boardTop + (machine.snake[s].y + 0.5) * cellSize;
              if (
                Math.abs(segX - fx) < (boxW + cellSize) * 0.5 &&
                Math.abs(segY - candidateY) < (plateHeight + cellSize) * 0.5
              ) {
                const altY =
                  candidateY < fy
                    ? Math.min(h - plateHeight * 0.5 - 6, fy + cellSize * 0.75 + plateHeight * 0.5)
                    : Math.max(plateHeight * 0.5 + 6, fy - cellSize * 0.75 - plateHeight * 0.5);
                candidateY = altY;
                break;
              }
            }

            const clampedX = Math.max(boxW * 0.5 + 8, Math.min(w - boxW * 0.5 - 8, fx));
            const clampedY = Math.max(plateHeight * 0.5 + 6, Math.min(h - plateHeight * 0.5 - 6, candidateY));
            const locked = activeEntity ? activeEntity.id === machine.lockedId : machine.lockedId !== null;
            const savedLen = activeEntity?.typedProgress ?? 0;
            const draftLen = locked ? countGraphemePrefix(machine.bridge.draft) : 0;
            if (locked && activeEntity) {
              lockedGeometry = {
                id: activeEntity.id,
                word,
                typed: Math.min(word.length, savedLen + draftLen),
                savedTyped: Math.min(word.length, savedLen),
                startX: clampedX - (word.length * atlas.glyphAdvanceCss) * 0.5,
                centerY: clampedY,
                advance: atlas.glyphAdvanceCss,
              };
            }

            drawAtlasWordLabel({
              ctx,
              atlas,
              word,
              centerX: clampedX,
              centerY: clampedY,
              typedCount: Math.min(word.length, savedLen + draftLen),
              typedAlpha: locked && feel.enabled ? 0.28 : undefined,
              locked,
              anyTargetLocked: machine.lockedId !== null,
              errorOnNext: locked && machine.incorrectKey,
              errorElapsedMs,
              pulsePhaseRad,
              reducedMotion: suppressed,
              plateHex: NEUTRAL_SWATCHES.step1.hex,
              plateAlpha: 0.96,
              worldBgHex: theme.worldBgHex,
              borderHex: plateBorderHex,
              out: labelOutRef.current,
            });
          }
        } else {
          // Standard target-based & sequential passage modes
          const slots = machine.pool.slots;
          for (let sIdx = 0; sIdx < slots.length && activeItemCount < scratch.length; sIdx++) {
            const entity = slots[sIdx];
            if (!entity.active) continue;

            const ex =
              entity.prevX !== undefined
                ? entity.prevX + (entity.x - entity.prevX) * interpAlpha
                : entity.x;
            const ey =
              entity.prevY !== undefined
                ? entity.prevY + (entity.y - entity.prevY) * interpAlpha
                : entity.y;

            let anchorX = ex * w;
            let anchorY = 38 + ey * Math.max(1, h - 92);

            if (reducedMotion && isDefense) {
              const cols = w < 600 ? 2 : 3;
              anchorX = ((activeItemCount % cols) + 0.5) * (w / cols);
              anchorY = 44 + Math.floor(activeItemCount / cols) * (plateHeight + 24);
            } else if (game === 'ghost-gp') {
              anchorX = w * 0.5;
              anchorY = h - Math.max(24, plateHeight * 0.6 + 8);
            } else if (game === 'daily-gauntlet') {
              anchorX = w * 0.5;
              anchorY = h * 0.34;
            } else if (game === 'boss-duel') {
              anchorX = w * 0.5;
              anchorY = h * 0.56;
            } else if (game === 'rhythm-typing') {
              anchorX = w * 0.5;
              anchorY = Math.min(h * 0.5, anchorY);
            }

            const displayWord =
              entity.kind === 'phantom' && at - entity.spawnedAt >= 1500
                ? maskPhantomWord(entity.word)
                : entity.word;
            const boxW = Math.max(32, displayWord.length * atlas.glyphAdvanceCss + padX * 2);

            const item = scratch[activeItemCount];
            item.id = entity.id;
            item.anchorX = anchorX;
            item.anchorY = anchorY;
            item.width = boxW;
            item.height = plateHeight;
            item.locked = entity.id === machine.lockedId;
            item.threat = ey;
            entityOrder[activeItemCount] = sIdx;
            activeItemCount++;
          }

          resolverRef.current!.resolve(
            scratch,
            {
              viewportWidth: w,
              viewportHeight: Math.max(64, h - (isDefense ? 36 : 8)),
              maxVerticalNudgePx: 24,
              gapPx: isDefense ? 24 : 6,
              marginPx: 8,
            },
            activeItemCount,
          );

          for (let i = 0; i < activeItemCount; i++) {
            const item = scratch[i];
            const entity = machine.pool.slots[entityOrder[i]];
            const locked = entity.id === machine.lockedId;
            const recoilY = locked && !suppressed ? -feedbackBus.targetRecoilPx : 0;

            if (isDefense) {
              drawEnemySilhouette(
                ctx,
                entity.kind,
                item.resolvedX,
                item.resolvedY + recoilY,
                plateHeight,
                theme.accentHex,
                NEUTRAL_SWATCHES.step1.hex,
                locked,
                entity.shieldHits ?? 0,
              );
              if (Math.hypot(item.anchorX - item.resolvedX, item.anchorY - item.resolvedY) > 14) {
                ctx.strokeStyle = NEUTRAL_SWATCHES.step3.hex;
                ctx.globalAlpha = 0.28;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(item.anchorX, item.anchorY);
                ctx.lineTo(item.resolvedX, item.resolvedY);
                ctx.stroke();
                ctx.globalAlpha = 1;
              }
            }

            const displayWord =
              entity.kind === 'phantom' && at - entity.spawnedAt >= 1500
                ? maskPhantomWord(entity.word)
                : entity.word;
            const savedLen = entity.typedProgress ?? 0;
            const draftLen = locked ? countGraphemePrefix(machine.bridge.draft) : 0;
            if (locked) {
              lockedGeometry = {
                id: entity.id,
                word: displayWord,
                typed: Math.min(displayWord.length, savedLen + draftLen),
                savedTyped: Math.min(displayWord.length, savedLen),
                startX: item.resolvedX - (displayWord.length * atlas.glyphAdvanceCss) * 0.5,
                centerY: item.resolvedY + recoilY,
                advance: atlas.glyphAdvanceCss,
              };
            }

            drawAtlasWordLabel({
              ctx,
              atlas,
              word: displayWord,
              centerX: item.resolvedX,
              centerY: item.resolvedY,
              typedCount: Math.min(displayWord.length, savedLen + draftLen),
              locked,
              anyTargetLocked: machine.lockedId !== null,
              // Typed letters burn off as effects, leaving only a faint scorch where they were.
              typedAlpha: locked && feel.enabled ? 0.28 : undefined,
              errorOnNext: locked && machine.incorrectKey,
              errorElapsedMs,
              pulsePhaseRad,
              reducedMotion: suppressed,
              plateHex: NEUTRAL_SWATCHES.step1.hex,
              plateAlpha: theme.plateAlpha,
              worldBgHex: theme.worldBgHex,
              borderHex: plateBorderHex,
              out: labelOutRef.current,
            });

            if (locked) {
              lockedTargetX = item.resolvedX;
              lockedTargetY = item.resolvedY + labelOutRef.current.plateHeight * 0.5;
              lockedTargetLane = Math.max(0, Math.min(2, entity.lane));
            }
          }
        }

        // Per-letter feedback: in the defense games each newly typed letter gets a bolt that lands
        // on its cell and burns it off the plate; every other game burns the letter off directly.
        const shotTracker = shotTrackerRef.current!;
        if (machine.phase === 'playing') {
          const shots = shotTracker.observe(lockedGeometry, hitThisFrame);
          if (feel.enabled && !isDefense) {
            for (const shot of shots) {
              feel.burnLetter({ x: shot.x, y: shot.y, glyph: shot.glyph, glyphSizePx: atlas.fontSizePx });
            }
          } else if (feel.enabled) {
            const originX = game === 'key-tower' ? ((lockedTargetLane + 0.5) / 3) * w : w * 0.5;
            const originY = game === 'key-tower' ? h - 43 - (machine.towers[lockedTargetLane] ?? 0) * 3 : h - 38;
            for (const shot of shots) {
              feel.fireBolt({
                originX,
                originY,
                targetX: shot.x,
                targetY: shot.y,
                glyph: shot.glyph,
                glyphSizePx: atlas.fontSizePx,
                colorHex: theme.accentHex,
              });
            }
          }
        }

        // Continuous beam is the fallback when per-letter bolts are disabled (effects "off").
        // `firing` is already false whenever reduced motion or focus mode suppresses motion.
        if (firing && isDefense && machine.lockedId !== null && !feel.enabled) {
          const originX = game === 'key-tower' ? ((lockedTargetLane + 0.5) / 3) * w : w * 0.5;
          const originY = game === 'key-tower' ? h - 43 - (machine.towers[lockedTargetLane] ?? 0) * 3 : h - 38;
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = theme.accentHex;
          ctx.lineWidth = 3.5;
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          ctx.moveTo(originX, originY);
          ctx.lineTo(lockedTargetX, lockedTargetY);
          ctx.stroke();

          ctx.lineWidth = 1.6;
          ctx.globalAlpha = 0.92;
          ctx.beginPath();
          ctx.moveTo(originX, originY);
          ctx.lineTo(lockedTargetX, lockedTargetY);
          ctx.stroke();
          ctx.restore();
        }

        if (feel.enabled) feel.draw(ctx);

        // Key Tower inter-wave typed upgrade prompt (§8.5)
        if (game === 'key-tower' && machine.canUpgrade) {
          const bannerW = Math.min(w - 24, 420);
          const bannerX = (w - bannerW) * 0.5;
          const bannerY = Math.max(12, h * 0.38);
          ctx.fillStyle = NEUTRAL_SWATCHES.step1.hex;
          ctx.strokeStyle = theme.accentHex;
          ctx.lineWidth = 1.4;
          drawRoundRect(ctx, bannerX, bannerY, bannerW, 34, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = NEUTRAL_SWATCHES.step4.hex;
          ctx.font = '600 11px "JetBrains Mono Variable", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            `SCRAP ${machine.scrap} · TYPE lane1 / lane2 / lane3 OR ready`,
            w * 0.5,
            bannerY + 17,
          );
        }

        // Boss Duel >= 1.0s telegraph banner (§8.8)
        const telegraph = view.bossTelegraph;
        if (game === 'boss-duel' && telegraph && telegraph.remainingMs > 0) {
          const bannerText = `▲ ${telegraph.label.toUpperCase()} · ${(telegraph.remainingMs / 1000).toFixed(1)}S`;
          ctx.font = '600 11px "JetBrains Mono Variable", monospace';
          const tw = Math.min(w - 24, Math.max(190, ctx.measureText(bannerText).width + 28));
          const bx = (w - tw) * 0.5;
          const by = 8;
          ctx.fillStyle = NEUTRAL_SWATCHES.step1.hex;
          ctx.strokeStyle = semantic.warn.hex;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          drawRoundRect(ctx, bx, by, tw, 24, 3);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = semantic.warn.hex;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(bannerText, w * 0.5, by + 12);
        }

        // Rhythm Typing Perfect/Great/Good/Miss cue with non-color geometric symbol (§8.4 & §13)
        if (game === 'rhythm-typing' && view.rhythmJudgement) {
          const j = view.rhythmJudgement;
          const cueLabel =
            j === 'perfect'
              ? '✓ PERFECT ±45MS'
              : j === 'great'
                ? '[ ] GREAT ±90MS'
                : j === 'good'
                  ? '▲ GOOD ±135MS'
                  : '× MISS';
          const cueHex =
            j === 'perfect'
              ? semantic.correct.hex
              : j === 'great'
                ? theme.accentHex
                : j === 'good'
                  ? semantic.warn.hex
                  : semantic.error.hex;
          ctx.font = '600 11px "JetBrains Mono Variable", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = cueHex;
          ctx.fillText(cueLabel, w * 0.5, Math.min(h - 12, h * 0.72 + 34));
        }

        // Floating score pops (~600 ms)
        if (feedbackBus.activeScorePopCount > 0) {
          ctx.font = '600 12px "JetBrains Mono Variable", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          for (let i = 0; i < feedbackBus.scorePops.length; i++) {
            const pop = feedbackBus.scorePops[i];
            if (!pop.active) continue;
            ctx.globalAlpha = Math.max(0, 1 - pop.ageMs / pop.lifeMs);
            ctx.fillStyle = theme.accentHex;
            ctx.fillText(`+${pop.scoreDelta}`, pop.x, pop.y);
          }
          ctx.globalAlpha = 1;
        }

        // Damage taken perimeter vignette (FlashLimiter clamped <= 10% red screen area, opacity <= 0.35)
        const vigOpacity = feedbackBus.damageVignetteOpacity;
        if (vigOpacity > 0.005) {
          const borderThickness = Math.max(3, Math.min(10, Math.round(Math.min(w, h) * 0.024)));
          ctx.strokeStyle = semantic.error.hex;
          ctx.lineWidth = borderThickness;
          ctx.globalAlpha = Math.min(0.35, vigOpacity);
          ctx.strokeRect(
            borderThickness * 0.5,
            borderThickness * 0.5,
            w - borderThickness,
            h - borderThickness,
          );
          ctx.globalAlpha = 1;
        } else if (feedbackBus.staticDamageBorderActive) {
          ctx.strokeStyle = semantic.error.hex;
          ctx.lineWidth = 2;
          ctx.strokeRect(1, 1, w - 2, h - 2);
        }
      },
    }),
    [
      machine,
      viewRef,
      feedbackBus,
      suppressed,
      reducedMotion,
      focusMode,
      textScale,
      colorblindPreset,
      cosmetics,
      playerProgress,
      bossProgress,
    ],
  );

  return <canvas ref={canvasRef} className="arcade-canvas" aria-hidden="true" />;
});
