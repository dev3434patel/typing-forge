import { graphemes } from '@/lib/typing-core/transcript';
import { resolveMatchedGrapheme, type MatchOptions } from '../input/intents';
import type { Entity, EntityKind } from './types';

export const FAIL_LINE_Y = 0.95;

/**
 * Time-to-impact against the fail line (§4.3: tie-break by time-to-impact, not pixel distance).
 * Stationary sequential targets (speed === 0) compare remaining distance directly.
 */
export function timeToImpact(entity: Pick<Entity, 'y' | 'speed'>): number {
  const remaining = Math.max(0, FAIL_LINE_Y - entity.y);
  return entity.speed > 0 ? remaining / entity.speed : remaining * 1e9;
}

export function remainingWord(entity: Pick<Entity, 'word' | 'typedProgress'>): string {
  const offset = entity.typedProgress ?? 0;
  if (offset <= 0) return entity.word;
  return graphemes(entity.word).slice(offset).join('');
}

/**
 * §14: Linearly interpolates entity world coordinates between the previous
 * and current 120 Hz simulation steps using FixedLoop's render `alpha` (`0..1`).
 */
export function interpolateEntityPosition(
  entity: Pick<Entity, 'x' | 'y' | 'prevX' | 'prevY'>,
  alpha: number,
): { x: number; y: number } {
  const t = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1;
  const px = entity.prevX ?? entity.x;
  const py = entity.prevY ?? entity.y;
  return {
    x: px + (entity.x - px) * t,
    y: py + (entity.y - py) * t,
  };
}

export class EntityPool {
  readonly slots: Entity[];
  private nextId = 1;
  constructor(readonly capacity = 24) {
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 64) throw new Error('Entity capacity must be 1–64');
    this.slots = Array.from({ length: capacity }, () => ({
      id: 0, active: false, word: '', x: 0, y: 0, speed: 0, lane: 0,
      kind: 'word' as const, phase: 0, spawnedAt: 0, beatAt: 0, typedProgress: 0,
      prevX: 0, prevY: 0, shieldHits: 0, maxShieldHits: 0,
    }));
  }
  get count(): number { let count = 0; for (const entity of this.slots) if (entity.active) count++; return count; }
  spawn(word: string, x: number, lane: number, speed: number, at: number, kind: EntityKind = 'word'): Entity | null {
    if (!word || !Number.isFinite(x + lane + speed + at)) throw new Error('Invalid entity');
    const entity = this.slots.find(slot => !slot.active);
    if (!entity) return null;
    const clampedX = Math.max(0.1, Math.min(0.9, x));
    const startY = 0.08;
    Object.assign(entity, {
      id: this.nextId++, active: true, word, x: clampedX, y: startY,
      prevX: clampedX, prevY: startY,
      speed: Math.max(0, speed), lane, kind, phase: 0, spawnedAt: at, beatAt: at + 3500, typedProgress: 0,
      shieldHits: 0, maxShieldHits: 0,
    });
    return entity;
  }
  get(id: number | null): Entity | undefined { return this.slots.find(entity => entity.active && entity.id === id); }
  release(id: number): void {
    const entity = this.get(id);
    if (entity) {
      entity.active = false;
      entity.typedProgress = 0;
      entity.shieldHits = 0;
      entity.maxShieldHits = 0;
    }
  }
  target(first: string, matchOptions: MatchOptions = { caseSensitive: true, strictQuotes: true }): Entity | undefined {
    let selected: Entity | undefined;
    let selectedTti = Infinity;
    for (const entity of this.slots) {
      if (!entity.active) continue;
      const units = graphemes(entity.word);
      const nextUnit = units[entity.typedProgress ?? 0];
      if (!nextUnit || !resolveMatchedGrapheme(first, nextUnit, matchOptions).matched) continue;
      const tti = timeToImpact(entity);
      if (
        !selected ||
        tti < selectedTti - 1e-9 ||
        (Math.abs(tti - selectedTti) <= 1e-9 && (entity.y > selected.y || (entity.y === selected.y && entity.id < selected.id)))
      ) {
        selected = entity;
        selectedTti = tti;
      }
    }
    return selected;
  }
  nearest(): Entity | undefined {
    let selected: Entity | undefined;
    let selectedTti = Infinity;
    for (const entity of this.slots) {
      if (!entity.active) continue;
      const tti = timeToImpact(entity);
      if (
        !selected ||
        tti < selectedTti - 1e-9 ||
        (Math.abs(tti - selectedTti) <= 1e-9 && (entity.y > selected.y || (entity.y === selected.y && entity.id < selected.id)))
      ) {
        selected = entity;
        selectedTti = tti;
      }
    }
    return selected;
  }
  clear(): void {
    for (const entity of this.slots) {
      entity.active = false;
      entity.typedProgress = 0;
      entity.shieldHits = 0;
      entity.maxShieldHits = 0;
    }
  }
}
