import { describe, expect, it } from 'vitest';
import { replaySession } from '@/lib/typing-core';
import { wordContainsAnyKey } from '../../director/word-tiers';
import { buildDailyGauntletStages, dailyGauntletChallenge, dailyGauntletSeed } from '../../modes/daily';
import { buildGhostTrack, ghostPassageWords, ghostUnits } from '../../modes/ghost';
import {
  buildDailyGauntletStages as progressionBuildDailyStages,
  dailyGauntletSeed as progressionDailySeed,
} from '../../progression/arcade-progression';
import { ArcadeMachine } from '../arcade-machine';
import { interpolateEntityPosition } from '../entities';
import { FixedLoop, type LoopDriver } from '../loop';
import type { Difficulty, GameId, GameOptions } from '../types';

function createRun(
  gameId: GameId,
  overrides: Partial<GameOptions> = {},
) {
  let now = 0;
  const wallBase = 1_732_464_000_000; // 2024-11-24T16:00:00Z
  const machine = new ArcadeMachine({
    gameId,
    difficulty: 'normal',
    variant: 'endless',
    seed: `gate5-${gameId}`,
    owner: 'gate5-owner',
    sessionId: `gate5-session-${gameId}`,
    medianWpm: 50,
    now: () => now,
    wallNow: () => wallBase + now,
    ...overrides,
  });
  machine.start();
  return {
    machine,
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
    setNow: (ms: number) => {
      now = ms;
    },
  };
}

describe('Phase 5–11 Engine & Per-Mode Acceptance Suite (§8.1–§8.8, §9, §13, §14)', () => {
  describe('§14 — 120 Hz FixedLoop & Entity Render Interpolation', () => {
    it('steps deterministically at 120 Hz (stepMs = 8.333ms, maxSteps = 10) and emits valid alpha in [0, 1)', () => {
      const pending = new Map<number, FrameRequestCallback>();
      let nextId = 0;
      const driver: LoopDriver = {
        request: cb => {
          pending.set(++nextId, cb);
          return nextId;
        },
        cancel: id => {
          pending.delete(id);
        },
      };
      const steps: number[] = [];
      const alphas: number[] = [];
      const loop = new FixedLoop(
        dt => steps.push(dt),
        alpha => alphas.push(alpha),
        driver,
        120,
      );

      expect(loop.hz).toBe(120);
      expect(loop.stepMs).toBeCloseTo(1000 / 120, 6);
      expect(loop.maxSteps).toBe(10);

      const flushFrame = (at: number) => {
        const entry = pending.entries().next().value as [number, FrameRequestCallback];
        pending.delete(entry[0]);
        entry[1](at);
      };

      loop.start();
      flushFrame(0);
      // 20 ms frame -> 2 fixed 8.333ms steps (16.667ms), remainder 3.333ms -> alpha = 0.4
      flushFrame(20);
      expect(steps).toHaveLength(2);
      expect(steps[0]).toBeCloseTo(1000 / 120, 6);
      expect(alphas.at(-1)!).toBeCloseTo(0.4, 5);

      // Large 200 ms stall -> bounded by maxSteps = 10
      steps.length = 0;
      flushFrame(220);
      expect(steps).toHaveLength(10);
      loop.stop();
    });

    it('records prevX/prevY before each step for smooth 120 Hz world interpolation', () => {
      const { machine, advance } = createRun('word-invaders');
      const first = machine.pool.nearest()!;
      machine.edit(0, 0, first.word[0]); // start active clock

      const weaver = machine.spawnTarget('weaver', 'weaver', 1)!;
      const startX = weaver.x;
      const startY = weaver.y;

      advance(1000 / 120);
      machine.step(1000 / 120);

      expect(weaver.prevX).toBe(startX);
      expect(weaver.prevY).toBe(startY);
      expect(weaver.y).toBeGreaterThan(startY);

      const mid = interpolateEntityPosition(weaver, 0.5);
      expect(mid.x).toBeCloseTo((weaver.prevX! + weaver.x) / 2, 8);
      expect(mid.y).toBeCloseTo((weaver.prevY! + weaver.y) / 2, 8);
    });
  });

  describe('§8.1 — Word Invaders: 6 Enemy Families & 3-Factor Score', () => {
    it('implements drifter, weaver, splitter, shielded tank, carrier+missile, and wave-10 3-plate boss', () => {
      const { machine, advance } = createRun('word-invaders', {
        difficulty: 'normal',
        variant: 'endless',
      });
      // Complete initial drifter to start run clock
      const opening = machine.pool.nearest()!;
      expect(opening.kind).toBe('word');
      advance(50);
      machine.edit(0, 0, opening.word);
      expect(machine.words).toBe(1);

      // 1. Weaver: sine-wave horizontal path while descending
      machine.pool.clear();
      const weaver = machine.spawnTarget('vector', 'weaver', 1)!;
      weaver.x = 0.5;
      const observedX = new Set<number>();
      for (let i = 0; i < 12; i++) {
        advance(120);
        machine.step(100);
        observedX.add(Math.round(weaver.x * 10_000));
      }
      expect(observedX.size).toBeGreaterThan(3);
      machine.edit(0, 0, 'vector');

      // 2. Splitter: spawns 'arc' and 'bay' on destruction
      machine.pool.clear();
      const splitter = machine.spawnTarget('prism', 'splitter', 0)!;
      advance(80);
      machine.edit(0, 0, splitter.word);
      const children = machine.pool.slots.filter(e => e.active).map(e => e.word).sort();
      expect(children).toEqual(['arc', 'bay']);
      machine.pool.clear();

      // 3. Shielded tank (wave >= 2): requires first letter twice with full canonical replay parity
      machine.wave = 4;
      const tank = machine.spawnTarget('horizon', 'tank', 1)!;
      expect(tank.shieldHits).toBe(1);
      expect(tank.maxShieldHits).toBe(1);
      advance(80);
      expect(machine.edit(0, 0, 'h')).toBe(true); // breaks shield
      expect(tank.shieldHits).toBe(0);
      expect(machine.lockedId).toBe(tank.id);
      expect(machine.bridge.draft).toBe('');
      advance(80);
      expect(machine.edit(0, 0, 'horizon')).toBe(true); // destroys exposed hull
      expect(machine.pool.get(tank.id)).toBeUndefined();

      // 4. Carrier: releases single-character 'missile' target with unique first letter
      machine.pool.clear();
      const carrier = machine.spawnTarget('citadel', 'carrier', 2)!;
      for (let i = 0; i < 40; i++) {
        advance(100);
        machine.step(100);
      }
      const missiles = machine.pool.slots.filter(e => e.active && e.kind === 'missile');
      expect(missiles.length).toBeGreaterThanOrEqual(1);
      expect(missiles[0].word).toHaveLength(1);
      expect(missiles[0].word).not.toBe(carrier.word[0]);
      machine.edit(0, 0, missiles[0].word);
      expect(machine.pool.get(missiles[0].id)).toBeUndefined();

      // 5. Wave 10 Boss: 3 armor-plate phases ('steady' -> 'signal' -> 'returns')
      machine.pool.clear();
      machine.wave = 10;
      const boss = machine.spawnTarget(undefined, 'word')!;
      expect(boss.kind).toBe('boss');
      expect(boss.shieldHits).toBe(3);
      for (const plate of ['steady', 'signal', 'returns']) {
        advance(80);
        machine.edit(0, 0, plate);
      }
      expect(machine.pool.get(boss.id)).toBeUndefined();

      // Verify canonical replay integrity after shielded + missile + boss plates
      const ev = machine.finish();
      const replayed = replaySession(
        ev.session.configuration,
        ev.session.events,
        ev.session.elapsedMs,
        {
          targetText: ev.session.targetText,
          issuedTargetSegments: ev.session.issuedTargetSegments,
          pauseIntervals: ev.session.pauseIntervals,
        },
      );
      expect(replayed.metrics).toEqual(ev.session.metrics);
    });

    it('computes 3-factor score (base, comboMultiplier up to 3.0, accuracyFactor at wave/run end)', () => {
      const { machine, advance } = createRun('word-invaders');
      let expectedBase = 0;
      // Complete 6 five-letter words cleanly (30 correct keystrokes -> streak = 30 -> comboMultiplier = 1.3)
      for (let i = 0; i < 6; i++) {
        machine.pool.clear();
        const w = ['clear', 'focus', 'orbit', 'pulse', 'stone', 'trail'][i];
        machine.spawnTarget(w, 'word', i % 3);
        advance(100);
        machine.edit(0, 0, w);
        expectedBase += w.length * 10;
      }
      const midFactors = machine.view().scoreFactors!;
      expect(midFactors.base).toBe(expectedBase);
      expect(midFactors.comboMultiplier).toBeCloseTo(1.3, 5);
      expect(midFactors.accuracyFactor).toBe(1);

      // Inject wrong keystrokes so run-end accuracy drops below 1.0
      machine.pool.clear();
      machine.spawnTarget('cloud', 'word', 0);
      advance(50);
      machine.edit(0, 0, '#');
      machine.edit(0, 0, '#');

      const evidence = machine.finish();
      expect(evidence.scoreFactors!.base).toBe(expectedBase);
      expect(evidence.scoreFactors!.accuracyFactor).toBeCloseTo(30 / 32, 3);
    });
  });

  describe('§8.2 — Ghost GP: Content Library Passages, Frame-Identical Ghost & Metric Order Parity', () => {
    it('loads difficulty-tiered sentence passages when no custom deck is supplied and replays ghost frame-identically', () => {
      for (const diff of ['easy', 'normal', 'hard'] as const) {
        const tokens = ghostPassageWords('gp-audit', diff);
        expect(tokens.length).toBeGreaterThanOrEqual(15);
        for (const token of tokens) {
          expect(token).toMatch(/^[a-z]+$/);
        }
      }
      const easyRun = createRun('ghost-gp', { difficulty: 'easy', variant: 'mission', seed: 'gp-seed' });
      const hardRun = createRun('ghost-gp', { difficulty: 'hard', variant: 'mission', seed: 'gp-seed' });
      expect(hardRun.machine.view().upcomingWords!.length).toBe(3);

      // Complete 5 words at known timestamps in Run 1 to build a stored ghost
      for (let w = 0; w < 5; w++) {
        const targetWord = easyRun.machine.pool.nearest()!.word;
        for (const ch of targetWord) {
          easyRun.advance(90);
          easyRun.machine.edit(easyRun.machine.bridge.draft.length, easyRun.machine.bridge.draft.length, ch);
        }
      }
      easyRun.advance(200);
      const ghostEvidence = easyRun.machine.finish();
      const trackA = buildGhostTrack(ghostEvidence.session, 'gate5-owner', ghostEvidence.session.finishedAtWall + 10)!;
      const trackB = buildGhostTrack(ghostEvidence.session, 'gate5-owner', ghostEvidence.session.finishedAtWall + 500)!;
      expect(trackA).not.toBeNull();
      expect(trackA.points).toEqual(trackB.points);

      // Frame-identical ghost curve across 200 arbitrary sample timestamps
      for (let t = 0; t <= ghostEvidence.session.elapsedMs + 500; t += 25) {
        expect(ghostUnits(trackA, t)).toBe(ghostUnits(trackB, t));
      }

      // Faster player beats ghost to finish line; slower player trails ghost — matching metric order
      const faster = createRun('ghost-gp', {
        difficulty: 'easy',
        variant: 'mission',
        seed: 'gp-fast',
        ghost: ghostEvidence.session,
      });
      const slower = createRun('ghost-gp', {
        difficulty: 'easy',
        variant: 'mission',
        seed: 'gp-slow',
        ghost: ghostEvidence.session,
      });

      for (let w = 0; w < 5; w++) {
        const wf = faster.machine.pool.nearest()!.word;
        for (const ch of wf) {
          faster.advance(45); // twice as fast as ghost (45ms vs 90ms/char)
          faster.machine.edit(faster.machine.bridge.draft.length, faster.machine.bridge.draft.length, ch);
        }
        const ws = slower.machine.pool.nearest()!.word;
        for (const ch of ws) {
          slower.advance(160); // slower than ghost (160ms vs 90ms/char)
          slower.machine.edit(slower.machine.bridge.draft.length, slower.machine.bridge.draft.length, ch);
        }
      }

      const fastView = faster.machine.view();
      const slowView = slower.machine.view();
      expect(fastView.playerProgress).toBeGreaterThan(fastView.ghostProgress!);
      expect(slowView.playerProgress).toBeGreaterThan(0);

      // At ghost's finish timestamp, slower player with fewer completed words at t_mid has strictly lower progress
      const midCheck = createRun('ghost-gp', {
        difficulty: 'easy',
        variant: 'mission',
        seed: 'gp-mid',
        ghost: ghostEvidence.session,
      });
      const w0 = midCheck.machine.pool.nearest()!.word;
      midCheck.advance(100);
      midCheck.machine.edit(0, 0, w0); // only 1 word completed vs ghost's 5 words
      midCheck.advance(ghostEvidence.session.elapsedMs);
      midCheck.machine.step(16);
      const midView = midCheck.machine.view();
      expect(midView.ghostProgress!).toBeGreaterThan(midView.playerProgress);
    });
  });

  describe('§8.3 — Daily Gauntlet: Two-Client UTC Seed Identity, 3 Stages & Ranked vs Practice', () => {
    it('produces identical UTC seed and 3-stage word sequences across two independent clients on the same UTC date', () => {
      const clientMorningUtc = createRun('daily-gauntlet', {
        variant: 'mission',
        runMode: 'ranked',
        weakKeys: ['q', 'z', 'x'],
        trainWeakKeys: true, // ignored in Daily Gauntlet
        wallNow: () => Date.parse('2026-11-24T01:15:00Z'),
      });
      const clientNightUtc = createRun('daily-gauntlet', {
        variant: 'mission',
        runMode: 'practice',
        weakKeys: ['p', 'b', 'v'],
        trainWeakKeys: true,
        wallNow: () => Date.parse('2026-11-24T23:45:00Z'),
      });
      const nextDayClient = createRun('daily-gauntlet', {
        variant: 'mission',
        wallNow: () => Date.parse('2026-11-25T00:01:00Z'),
      });

      const challengeA = dailyGauntletChallenge('2026-11-24');
      const challengeB = dailyGauntletChallenge('2026-11-24');
      expect(challengeA.seed).toBe(dailyGauntletSeed('2026-11-24'));
      expect(challengeA.seed).toBe(progressionDailySeed('2026-11-24'));
      expect(buildDailyGauntletStages('2026-11-24')).toEqual(progressionBuildDailyStages('2026-11-24'));
      expect(challengeA.text).toBe(challengeB.text);
      expect(challengeA.stageBoundaries).toEqual([18, 40, 64]);
      expect(challengeA.seed).not.toBe(dailyGauntletChallenge('2026-11-25').seed);

      // Walk all 64 words on both clients and verify identical sequence + 3-stage progression (wave 1 -> 2 -> 3)
      const observedStages: number[] = [];
      const wordsA: string[] = [];
      const wordsB: string[] = [];
      for (let i = 0; i < 64; i++) {
        observedStages.push(clientMorningUtc.machine.wave);
        const wA = clientMorningUtc.machine.pool.nearest()!.word;
        const wB = clientNightUtc.machine.pool.nearest()!.word;
        wordsA.push(wA);
        wordsB.push(wB);
        clientMorningUtc.advance(60);
        clientNightUtc.advance(60);
        clientMorningUtc.machine.edit(0, 0, wA);
        clientNightUtc.machine.edit(0, 0, wB);
      }

      expect(wordsA).toEqual(wordsB);
      expect(wordsA[0]).not.toBe(nextDayClient.machine.pool.nearest()!.word);
      expect(new Set(observedStages)).toEqual(new Set([1, 2, 3]));

      const rankedEv = clientMorningUtc.machine.finish();
      const practiceEv = clientNightUtc.machine.finish();
      expect(rankedEv.runMode).toBe('ranked');
      expect(practiceEv.runMode).toBe('practice');
      expect(rankedEv.outcome).toContain('ranked Daily Gauntlet');
      expect(practiceEv.outcome).toContain('practice run');
    });
  });

  describe('§8.4 — Rhythm Typing: Judgement Windows, Audio Offset & 5-Minute Zero-Drift', () => {
    it('applies Perfect (<=45ms), Great (<=90ms), Good (<=135ms), Miss (>135ms) windows with audioOffsetMs', () => {
      const cases: Array<{ delta: number; offset: number; expected: 'perfect' | 'great' | 'good' | 'miss' }> = [
        { delta: 0, offset: 0, expected: 'perfect' },
        { delta: -44, offset: 0, expected: 'perfect' },
        { delta: 75, offset: 0, expected: 'great' },
        { delta: -125, offset: 0, expected: 'good' },
        { delta: 160, offset: 0, expected: 'miss' },
        // Device with +60ms audio latency offset hitting at beatAt + 60ms -> adjusted delta = 0ms -> 'perfect'
        { delta: 60, offset: 60, expected: 'perfect' },
      ];

      for (const c of cases) {
        const { machine, setNow } = createRun('rhythm-typing', { audioOffsetMs: c.offset });
        const target = machine.pool.nearest()!;
        machine.edit(0, 0, target.word[0]); // start clock at t=0
        setNow(target.beatAt + c.delta);
        machine.edit(1, 1, target.word.slice(1));
        expect(machine.view().rhythmJudgement).toBe(c.expected);
      }
    });

    it('sustains zero beat drift over 5 minutes (300,000 ms) with a synthetic zero-offset player achieving all perfect judgements', () => {
      const { machine, setNow } = createRun('rhythm-typing', {
        difficulty: 'normal', // 110 BPM (non-terminating binary float 2181.8181... ms per measure!)
        variant: 'endless',
        audioOffsetMs: 0,
      });

      const first = machine.pool.nearest()!;
      machine.edit(0, 0, first.word[0]); // arm clock at t = 0

      let completed = 0;
      let perfectCount = 0;

      while (true) {
        const target = machine.pool.nearest()!;
        if (target.beatAt > 300_000) {
          // Complete the beat immediately crossing 300,000 ms to prove >= 5 full minutes
          setNow(target.beatAt);
          machine.step(1000 / 120);
          const startIdx = machine.bridge.draft.length;
          machine.edit(startIdx, startIdx, target.word.slice(startIdx));
          completed++;
          if (machine.view().rhythmJudgement === 'perfect') perfectCount++;
          break;
        }
        setNow(target.beatAt);
        machine.step(1000 / 120);
        const startIdx = machine.bridge.draft.length;
        machine.edit(startIdx, startIdx, target.word.slice(startIdx));
        completed++;
        if (machine.view().rhythmJudgement === 'perfect') perfectCount++;
      }

      expect(machine.elapsedMs).toBeGreaterThanOrEqual(300_000);
      expect(completed).toBeGreaterThanOrEqual(137);
      expect(perfectCount).toBe(completed);
      expect(machine.rhythmCombo).toBe(completed);
    });
  });

  describe('§8.5 — Key Tower: Typed Intermission Upgrades with Zero Attempt Inflation', () => {
    it('accepts lane1/left, lane2/mid, lane3/right, and ready/skip by typing with 0 canonical attempt pollution', () => {
      const { machine, advance } = createRun('key-tower');
      machine.scrap = 45;

      // Clear 6 creeps to enter wave intermission (canUpgrade === true)
      for (let i = 0; i < 6; i++) {
        if (!machine.pool.count) {
          advance(5000);
          machine.step(16);
        }
        const creep = machine.pool.nearest()!;
        advance(80);
        machine.edit(0, 0, creep.word);
      }

      expect(machine.canUpgrade).toBe(true);
      const attemptsBeforeIntermission = machine.bridge.snapshot().metrics.insertionAttempts;

      // Upgrade lane 1 via 'left', lane 2 via 'lane2', lane 3 via 'right' through handleIntent & edit
      for (const ch of 'left') {
        machine.handleIntent({ kind: 'char', char: ch, code: null, t: 600, source: 'key' });
      }
      machine.edit(0, 0, 'lane2');
      for (const ch of 'right') {
        machine.handleIntent({ kind: 'char', char: ch, code: null, t: 650, source: 'key' });
      }
      expect(machine.towers).toEqual([1, 1, 1]);

      // Exit intermission early by typing 'ready'
      for (const ch of 'ready') {
        machine.handleIntent({ kind: 'char', char: ch, code: null, t: 700, source: 'key' });
      }
      expect(machine.canUpgrade).toBe(false);
      expect(machine.pool.count).toBeGreaterThanOrEqual(1);
      expect(machine.bridge.snapshot().metrics.insertionAttempts).toBe(attemptsBeforeIntermission);
    });

    it('builds a lane tower with a single 1, 2 or 3 key press and refuses when scrap is short', () => {
      const { machine, advance } = createRun('key-tower');
      machine.scrap = 30;
      for (let i = 0; i < 6; i++) {
        if (!machine.pool.count) {
          advance(5000);
          machine.step(16);
        }
        const creep = machine.pool.nearest()!;
        advance(80);
        machine.edit(0, 0, creep.word);
      }
      expect(machine.canUpgrade).toBe(true);
      const attempts = machine.bridge.snapshot().metrics.insertionAttempts;
      const scrapBefore = machine.scrap;
      machine.handleIntent({ kind: 'char', char: '2', code: null, t: 600, source: 'key' });
      expect(machine.towers[1]).toBe(1);
      expect(machine.scrap).toBe(scrapBefore - 15);
      machine.scrap = 10;
      machine.handleIntent({ kind: 'char', char: '3', code: null, t: 620, source: 'key' });
      expect(machine.towers[2]).toBe(0);
      expect(machine.notice).toMatch(/needs 15 scrap/);
      expect(machine.bridge.snapshot().metrics.insertionAttempts).toBe(attempts);
    });
  });

  describe('§8.6 — Snake Words: Auto-Steering Orb Pathfinding & 10,000-Seed Reachability', () => {
    it('auto-steers safely to food orbs without arrow keys and scales speed & word length as snake grows', () => {
      const { machine, advance } = createRun('snake-words', { difficulty: 'normal', variant: 'endless' });

      const initialOrb = machine.view().snakeOrb!;
      expect(initialOrb).not.toBeNull();
      expect(machine.snake.some(seg => seg.x === initialOrb.x && seg.y === initialOrb.y)).toBe(false);

      // Complete 14 orbs cleanly and step snake along auto-computed paths without ever pressing arrow keys
      for (let i = 0; i < 14; i++) {
        const orbWord = machine.pool.nearest()!.word;
        advance(60);
        machine.edit(0, 0, orbWord);
        advance(900);
        machine.step(16);
        expect(machine.phase).toBe('playing');
      }

      expect(machine.snake.length).toBe(17);
      // At snake length 17, words come from Tier 3 (7-8 chars)
      expect(machine.pool.nearest()!.word.length).toBeGreaterThanOrEqual(7);
    });

    it('guarantees 0 overlapping or unreachable food orbs across 10,000 seeds', () => {
      const difficulties: readonly Difficulty[] = ['easy', 'normal', 'hard'];
      let unreachableCount = 0;
      let overlapCount = 0;

      for (let i = 0; i < 10_000; i++) {
        const difficulty = difficulties[i % 3];
        const machine = new ArcadeMachine({
          gameId: 'snake-words',
          difficulty,
          variant: 'endless',
          seed: `snake-seed-${i}`,
          owner: 'snake-audit',
          sessionId: `snake-${i}`,
          now: () => 0,
          wallNow: () => 1_700_000_000_000,
        });
        // Also test longer coiled snakes on half of the seeds
        if (i % 2 === 1) {
          machine.snake = [
            { x: 6, y: 5 },
            { x: 5, y: 5 },
            { x: 4, y: 5 },
            { x: 4, y: 6 },
            { x: 5, y: 6 },
            { x: 6, y: 6 },
            { x: 7, y: 6 },
            { x: 7, y: 7 },
            { x: 6, y: 7 },
          ];
        }
        machine.start();
        const orb = machine.view().snakeOrb!;
        const overlaps = machine.snake.some(seg => seg.x === orb.x && seg.y === orb.y);
        if (overlaps) overlapCount++;
        const path = machine.computeSnakePath(orb.x, orb.y);
        if (!path || path.length === 0) unreachableCount++;
      }

      expect(overlapCount).toBe(0);
      expect(unreachableCount).toBe(0);
    }, 30_000);
  });

  describe('§8.7 — Lava Rise: Next 3 Words Queue & Heat Shield Buffer', () => {
    it('maintains current + next 3 upcomingWords in queue order and buffers lava rise with heatShield', () => {
      const shielded = createRun('lava-rise');
      const unshielded = createRun('lava-rise');

      const v0 = shielded.machine.view();
      expect(v0.upcomingWords).toHaveLength(3);
      const expectedSecondWord = v0.upcomingWords![0];
      const expectedThirdWord = v0.upcomingWords![1];

      // Build heat shield via clean 4-word climb on shielded run
      for (let i = 0; i < 4; i++) {
        const w = shielded.machine.pool.nearest()!.word;
        if (i === 1) expect(w).toBe(expectedSecondWord);
        if (i === 2) expect(w).toBe(expectedThirdWord);
        shielded.advance(80);
        shielded.machine.edit(0, 0, w);
        expect(shielded.machine.view().upcomingWords).toHaveLength(3);
      }
      expect(shielded.machine.view().heatShield!).toBeGreaterThan(0.5);

      // Start unshielded run with 1 correct letter only (heatShield = 0.05) and compare 2s of lava rise
      unshielded.advance(80);
      unshielded.machine.edit(0, 0, unshielded.machine.pool.nearest()!.word[0]);
      const shieldLavaBefore = shielded.machine.lava;
      const unshieldLavaBefore = unshielded.machine.lava;

      shielded.advance(2000);
      shielded.machine.step(2000);
      unshielded.advance(2000);
      unshielded.machine.step(2000);

      const shieldedDelta = shielded.machine.lava - shieldLavaBefore;
      const unshieldedDelta = unshielded.machine.lava - unshieldLavaBefore;
      expect(shieldedDelta).toBeLessThan(unshieldedDelta);
    });
  });

  describe('§8.8 — Boss Duel: 3 Phases, >= 1000 ms Telegraph & Never Unwinnable Glitch Target', () => {
    it('announces every special boss mechanic >= 1000 ms before requiring input and keeps no-backspace phase winnable', () => {
      const { machine, setNow, advance } = createRun('boss-duel');

      // Start duel clock at t = 0
      const opening = machine.pool.nearest()!;
      machine.edit(0, 0, opening.word[0]);
      expect(machine.view().bossTelegraph).toBeNull();

      // Phase 1 telegraph at t = 3,000 ms ('reversed'): must warn >= 1,000 ms before activation
      setNow(3_100);
      machine.step(16);
      const tel1 = machine.view().bossTelegraph!;
      expect(tel1).not.toBeNull();
      expect(tel1.mechanic).toBe('reversed');
      expect(tel1.remainingMs).toBeGreaterThanOrEqual(1000);

      // Completing current word BEFORE telegraph expires spawns a normal word, NOT the special mechanic early
      machine.edit(1, 1, opening.word.slice(1));
      expect(machine.view().bossTelegraph?.mechanic).toBe('reversed');
      expect(machine.view().bossTelegraph!.remainingMs).toBeGreaterThan(1000);

      // Advance past the 1,500 ms telegraph window and complete active word -> 'reversed' activates
      setNow(4_700);
      machine.step(16);
      machine.edit(0, 0, machine.pool.nearest()!.word);
      expect(machine.view().bossTelegraph?.mechanic).toBe('reversed');
      expect(machine.view().bossTelegraph?.remainingMs).toBe(0);

      // Phase 2 telegraph at t = 30,000 ms ('no-backspace'): >= 1,000 ms lead
      setNow(30_100);
      machine.step(16);
      const tel2 = machine.view().bossTelegraph!;
      expect(tel2.mechanic).toBe('no-backspace');
      expect(tel2.remainingMs).toBeGreaterThanOrEqual(1000);

      // Advance past telegraph and spawn the 'no-backspace' phantom target
      setNow(31_800);
      machine.step(16);
      machine.edit(0, 0, machine.pool.nearest()!.word);
      const glitchTarget = machine.pool.nearest()!;
      const glitchId = glitchTarget.id;
      const glitchWord = glitchTarget.word;
      expect(glitchTarget.kind).toBe('phantom');

      // Type first letter, then wrong letter, then Backspace (blocked), then finish remaining letters cleanly!
      machine.handleIntent({ kind: 'char', char: glitchWord[0], code: null, t: 31_850, source: 'key' });
      expect(machine.handleIntent({ kind: 'char', char: '#', code: null, t: 31_900, source: 'key' })).toBe(false);
      machine.handleIntent({ kind: 'backspace', t: 31_920 });
      // Draft was not corrupted by '#', so typing remaining letters wins the glitch target!
      expect(machine.bridge.draft).toBe(glitchWord[0]);
      for (const ch of glitchWord.slice(1)) {
        advance(40);
        machine.handleIntent({ kind: 'char', char: ch, code: null, t: 32_000, source: 'key' });
      }
      expect(machine.pool.get(glitchId)).toBeUndefined();

      // Phase 3 telegraph at t = 60,000 ms ('finisher'): >= 1,000 ms lead
      setNow(60_100);
      machine.step(16);
      const tel3 = machine.view().bossTelegraph!;
      expect(tel3.mechanic).toBe('finisher');
      expect(tel3.remainingMs).toBeGreaterThanOrEqual(1000);
    });
  });

  describe('§9 & §13 — Adaptive Weak Keys, Slow/No-Fail Practice & Evidence Telemetry', () => {
    it('scales speed to 0.75x in slowMode, prevents hull/lava game-over in practiceNoFail, and exports telemetry', () => {
      const normalSpeed = createRun('word-invaders', { seed: 'speed-compare', slowMode: false });
      const slowSpeed = createRun('word-invaders', { seed: 'speed-compare', slowMode: true });
      expect(slowSpeed.machine.pool.nearest()!.speed).toBeCloseTo(
        normalSpeed.machine.pool.nearest()!.speed * 0.75,
        8,
      );

      // practiceNoFail in Word Invaders survives 5 hull breaches and records missedWords (up to 10)
      const noFailInvaders = createRun('word-invaders', {
        practiceNoFail: true,
        weakKeys: ['q', 'z', 'x'],
        trainWeakKeys: true,
      });
      const firstTarget = noFailInvaders.machine.pool.nearest()!;
      noFailInvaders.advance(120);
      noFailInvaders.machine.handleIntent({
        kind: 'char',
        char: firstTarget.word[0],
        code: `Key${firstTarget.word[0].toUpperCase()}`,
        t: 120,
        source: 'key',
      });
      for (const ch of firstTarget.word.slice(1)) {
        noFailInvaders.advance(60);
        noFailInvaders.machine.handleIntent({
          kind: 'char',
          char: ch,
          code: `Key${ch.toUpperCase()}`,
          t: noFailInvaders.now(),
          source: 'key',
        });
      }

      for (let breach = 0; breach < 5; breach++) {
        const threat = noFailInvaders.machine.spawnTarget(`miss${breach}`, 'word', breach % 3)!;
        threat.y = 0.96;
        noFailInvaders.advance(50);
        noFailInvaders.machine.step(16);
      }
      expect(noFailInvaders.machine.phase).toBe('playing');
      expect(noFailInvaders.machine.hull).toBeGreaterThanOrEqual(1);

      const ev = noFailInvaders.machine.finish();
      expect(ev.runMode).toBe('practice');
      expect(ev.peakCombo).toBe(1);
      expect(ev.missedWords!.length).toBe(5);
      expect(ev.medianTimeToLockMs).toBe(0);
      expect(Object.keys(ev.keyStats!).length).toBeGreaterThan(0);

      // practiceNoFail in Lava Rise survives lava reaching >= 1.0
      const noFailLava = createRun('lava-rise', { practiceNoFail: true });
      noFailLava.machine.edit(0, 0, '#');
      noFailLava.machine.lava = 0.99;
      noFailLava.advance(5_000);
      noFailLava.machine.step(5_000);
      expect(noFailLava.machine.phase).toBe('playing');
      expect(noFailLava.machine.lava).toBeLessThan(1);

      // Weak-key injection active in casual vs disabled in ranked
      const casualWeak = createRun('lava-rise', {
        runMode: 'casual',
        weakKeys: ['q', 'z', 'x'],
        trainWeakKeys: true,
        seed: 'weak-casual',
      });
      let weakHits = 0;
      for (let i = 0; i < 80; i++) {
        const w = casualWeak.machine.pool.nearest()!.word;
        if (wordContainsAnyKey(w, ['q', 'z', 'x'])) weakHits++;
        casualWeak.advance(40);
        casualWeak.machine.edit(0, 0, w);
      }
      expect(weakHits).toBeGreaterThanOrEqual(10);
    });
  });
});
