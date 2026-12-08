import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { DailyBoard } from '@/services/php-api';

vi.mock('@/services/php-api', () => ({ isBackendConfigured: true, dailyGauntletApi: { board: vi.fn(() => new Promise(() => {})) } }));
const { DailyBoardPanel } = await import('../DailyBoardPanel');

const board: DailyBoard = {
  utcDate: '2026-12-08',
  players: 3,
  entries: [
    { rank: 1, handle: 'ace', score: 1483, wpm: 121.4, accuracy: 98.2, completedWords: 64, elapsedMs: 30000, isYou: false },
    { rank: 2, handle: 'dev', score: 1296, wpm: 110.2, accuracy: 94.0, completedWords: 64, elapsedMs: 33000, isYou: true },
  ],
  you: { rank: 2, score: 1296, wpm: 110.2, accuracy: 94, completedWords: 64, status: 'verified' },
};
const render = (props: Partial<Parameters<typeof DailyBoardPanel>[0]> = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <DailyBoardPanel signedIn refreshKey={0} submit={{ kind: 'idle' }} seededBoard={board} {...props} />
    </MemoryRouter>,
  );

describe('DailyBoardPanel', () => {
  it('lists ranked runs, marks your row and explains the score', () => {
    const html = render();
    expect(html).toContain('2026-12-08 UTC · 3 players');
    expect(html).toContain('dev (you)');
    expect(html).toContain('1,483');
    expect(html).toContain('98.2%');
    expect(html).toContain('Board score = Net WPM × accuracy² × 10 + 5 per word');
    expect(html).not.toContain('Sign in</a> to put');
  });
  it('shows submission progress, success and failure in words', () => {
    expect(render({ submit: { kind: 'sending' } })).toContain('Sending your ranked run for a server replay');
    expect(render({ submit: { kind: 'done', notice: 'Replayed on the server.', score: 1296 } })).toContain('Board score 1,296.');
    expect(render({ submit: { kind: 'error', message: 'Closed.' } })).toContain('role="alert"');
  });
  it('invites signed-out players to sign in and handles an empty day', () => {
    const html = render({ signedIn: false, seededBoard: { ...board, entries: [], players: 0, you: null } });
    expect(html).toContain('No ranked runs yet today');
    expect(html).toContain('to put your ranked run on the board');
  });
});
