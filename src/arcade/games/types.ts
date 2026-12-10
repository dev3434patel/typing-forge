import type { GameAudio } from '../core/audio';
import type { Effects } from '../core/fx';
import type { RunStats } from '../core/metrics';
import type { Rng } from '../core/random';

export type GameId = 'sky-strike' | 'word-stack' | 'high-wire' | 'ghost-sprint';
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface GameContext {
  width: number;
  height: number;
  rng: Rng;
  fx: Effects;
  audio: GameAudio;
  stats: RunStats;
  /** Weak letters from the player's skill model. */
  focus: readonly string[];
  /** Difficulty or sprint length, e.g. "normal", "30", "daily". */
  variant: string;
  reduced: boolean;
  demo: boolean;
  /** The personal best for this variant (for ghosts and targets). */
  best: { score: number; wpm: number; timeline?: number[] } | null;
}

export interface HudItem { label: string; value: string }

export interface GameHud {
  score: number;
  items: HudItem[];
  /** 0..1 pressure meter, drawn as a thin bar (shields, stack height, balance). */
  danger?: number;
  dangerLabel?: string;
}

export interface SkillGame {
  readonly id: GameId;
  readonly over: boolean;
  readonly score: number;
  resize(width: number, height: number): void;
  update(dt: number, now: number): void;
  render(ctx: CanvasRenderingContext2D): void;
  /** A printable character the player typed. */
  type(char: string, now: number): void;
  backspace?(now: number): void;
  enter?(now: number): void;
  hud(now: number): GameHud;
  /** The next character a demo bot would press, for hub previews. */
  demoKey(): string | null;
  /** Ghost Sprint: correct characters every 250 ms. */
  timeline?(): number[];
  /** Overrides the results WPM (timed sprints measure over the whole clock). */
  finalWpm?(): number;
  /** Short line for the results screen, e.g. "Reached wave 7". */
  resultLine(): string;
}
