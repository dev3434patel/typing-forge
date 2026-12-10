import { GhostSprint } from './games/ghost-sprint';
import { HighWire } from './games/high-wire';
import { SkyStrike } from './games/sky-strike';
import { WordStack } from './games/word-stack';
import type { GameContext, GameId, SkillGame } from './games/types';

export interface GameVariant { id: string; label: string }

export interface GameInfo {
  id: GameId;
  name: string;
  tagline: string;
  skill: string;
  howTo: readonly string[];
  variants: readonly GameVariant[];
  defaultVariant: string;
  accent: string;
  seoTitle: string;
  seoDescription: string;
}

const DIFFICULTY: readonly GameVariant[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Hard' },
];

export const GAMES: readonly GameInfo[] = [
  {
    id: 'sky-strike',
    name: 'Sky Strike',
    tagline: 'Words dive at your ship. Type them before they hit.',
    skill: 'Reaction and word recognition',
    howTo: [
      'Type the first letter of any word to lock on. Each correct letter fires a bolt.',
      'Finish the word to destroy the ship. Wrong keys break your combo.',
      'Every fifth wave brings a carrier. Press Enter for an EMP when you are swamped.',
    ],
    variants: DIFFICULTY,
    defaultVariant: 'normal',
    accent: '#FF8A2A',
    seoTitle: 'Sky Strike: typing shooter game',
    seoDescription: 'Free typing shooter. Lock on to words, fire a bolt with every letter and survive wave after wave. Builds fast, accurate word recognition.',
  },
  {
    id: 'word-stack',
    name: 'Word Stack',
    tagline: 'Blocks fall and pile up. Clear them before they reach the top.',
    skill: 'Choosing fast under pressure',
    howTo: [
      'Type any word you can see. When it is complete, its block shatters.',
      'Backspace fixes a slip. Enter clears what you typed.',
      'Clearing low blocks scores more. A full column ends the run.',
    ],
    variants: DIFFICULTY,
    defaultVariant: 'normal',
    accent: '#FFC15E',
    seoTitle: 'Word Stack: falling words typing game',
    seoDescription: 'Free typing game where word blocks fall and stack up. Type any word to shatter it and keep the stack low. Trains quick choices and clean typing.',
  },
  {
    id: 'high-wire',
    name: 'High Wire',
    tagline: 'Walk the wire over the city. Every mistake costs balance.',
    skill: 'Accuracy at speed',
    howTo: [
      'Type the sentence. Each correct letter moves the walker forward.',
      'A wrong key tips the balance. A few in a row and they fall.',
      'Finish a sentence with no mistakes for a 200 point bonus.',
    ],
    variants: [{ id: 'easy', label: 'Words' }, { id: 'normal', label: 'Sentences' }, { id: 'hard', label: 'Windy' }],
    defaultVariant: 'normal',
    accent: '#3FE0D0',
    seoTitle: 'High Wire: typing accuracy game',
    seoDescription: 'Free typing accuracy game. Type real sentences to walk a wire across a night city. Mistakes tip your balance, so accuracy matters more than speed.',
  },
  {
    id: 'ghost-sprint',
    name: 'Ghost Sprint',
    tagline: 'Race the ghost of your best run. Only correct letters count.',
    skill: 'Sustained speed',
    howTo: [
      'The clock starts on your first key. Type the words as fast as you can.',
      'Wrong keys do not move you. Your car moves with every correct letter.',
      'Beat your best and the ghost updates to your new run.',
    ],
    variants: [{ id: '30', label: '30 seconds' }, { id: '60', label: '60 seconds' }],
    defaultVariant: '30',
    accent: '#C9A7FF',
    seoTitle: 'Ghost Sprint: typing race against your best',
    seoDescription: 'Free typing race against a ghost of your own best run and two pace bots. 30 or 60 second sprints that push your typing speed up.',
  },
];

export const gameInfo = (id: string | undefined): GameInfo | undefined => GAMES.find(game => game.id === id);

export const DAILY_VARIANT = 'daily';

export function createGame(id: GameId, context: GameContext): SkillGame {
  switch (id) {
    case 'sky-strike': return new SkyStrike(context);
    case 'word-stack': return new WordStack(context);
    case 'high-wire': return new HighWire(context);
    case 'ghost-sprint': return new GhostSprint(context);
  }
}
