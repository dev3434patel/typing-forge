import { beforeEach, describe, expect, it } from 'vitest';
import { emptyProfile } from '@/domain/progression/engine';
import { seasonForDate } from '@/domain/progression/season';
import { savePracticeStyle, clearPracticeStyle } from '@/services/practice-style';
import { saveSeasonBanner, clearSeasonBanners } from '@/services/season-customization';
import {
  ARCADE_ACHIEVEMENTS,
  COSMETIC_INVARIANCE,
  advanceDailyGauntletStreak,
  applyCosmeticLoadoutToGameplay,
  buildDailyGauntletStages,
  clearArcadeProgression,
  clearBackendArcadeProgression,
  compactCloudArcadeProgression,
  computeWeeklyArcadeSummary,
  createBackendArcadeSyncAdapter,
  createEmptyArcadeProgression,
  dailyGauntletSeed,
  emptyDailyGauntletStreak,
  freezesRemainingForUtcDate,
  isoWeekKey,
  mergeArcadeProgressionStates,
  pbSlotKey,
  readArcadeProgression,
  recordArcadeRun,
  resolveArcadeCosmeticLoadout,
  saveArcadeRun,
  syncArcadeProgression,
  type ArcadeProgressionState,
  type ArcadeProgressionSyncAdapter,
  type StorageLike,
} from '../arcade-progression';

function createMockStorage(): StorageLike & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe('Phase 8 (GATE 8) — Ethical Arcade Progression, PBs, Ghosts, Streaks & Cosmetics (§11)', () => {
  beforeEach(async () => {
    localStorage.clear();
    await clearArcadeProgression('alice', { disableIndexedDb: true });
    await clearArcadeProgression('bob', { disableIndexedDb: true });
  });

  it('computes PB deltas (scoreDelta, wpmDelta, accuracyDelta) and retains PB ghost replays per gameId + difficulty', () => {
    const initial = createEmptyArcadeProgression('alice');

    // Run 1: First-ever run sets initial PB and stores PB ghost log.
    const r1 = recordArcadeRun(initial, {
      runId: 'run-1',
      ownerId: 'alice',
      gameId: 'word-invaders',
      difficulty: 'normal',
      variant: 'mission',
      finishedAt: 1_760_000_000_000,
      score: 4_200,
      wpm: 68.4,
      accuracy: 95.2,
      elapsedMs: 90_000,
      completedWords: 42,
      strayKeys: 1,
      keystrokeLog: [
        { t: 100, kind: 'char', char: 'a', correct: true },
        { t: 220, kind: 'char', char: 'r', correct: true },
        { t: 340, kind: 'char', char: 'c', correct: true },
      ],
    });

    expect(r1.pbDelta.isFirstRun).toBe(true);
    expect(r1.pbDelta.isNewPersonalBest).toBe(true);
    expect(r1.pbDelta.scoreDelta).toBe(4_200);
    expect(r1.pbDelta.wpmDelta).toBeNull();
    expect(r1.pbDelta.accuracyDelta).toBeNull();

    const slot = pbSlotKey('word-invaders', 'normal');
    expect(r1.state.personalBests[slot]?.score).toBe(4_200);
    expect(r1.state.pbGhosts[slot]?.runId).toBe('run-1');
    expect(r1.state.pbGhosts[slot]?.keystrokeLog).toHaveLength(3);

    // Run 2: Below PB -> negative scoreDelta, PB & ghost remain run-1.
    const r2 = recordArcadeRun(r1.state, {
      runId: 'run-2',
      ownerId: 'alice',
      gameId: 'word-invaders',
      difficulty: 'normal',
      finishedAt: 1_760_000_100_000,
      score: 3_900,
      wpm: 64.0,
      accuracy: 93.0,
      elapsedMs: 85_000,
      completedWords: 38,
      strayKeys: 2,
      keystrokeLog: [{ t: 110, kind: 'char', char: 'z', correct: true }],
    });

    expect(r2.pbDelta.isFirstRun).toBe(false);
    expect(r2.pbDelta.isNewPersonalBest).toBe(false);
    expect(r2.pbDelta.scoreDelta).toBe(-300);
    expect(r2.pbDelta.wpmDelta).toBe(-4.4);
    expect(r2.pbDelta.accuracyDelta).toBe(-2.2);
    expect(r2.state.personalBests[slot]?.runId).toBe('run-1');
    expect(r2.state.pbGhosts[slot]?.runId).toBe('run-1');

    // Run 3: Beats PB -> positive deltas, updates PB and PB ghost.
    const r3 = recordArcadeRun(r2.state, {
      runId: 'run-3',
      ownerId: 'alice',
      gameId: 'word-invaders',
      difficulty: 'normal',
      finishedAt: 1_760_000_200_000,
      score: 5_150,
      wpm: 74.9,
      accuracy: 97.1,
      elapsedMs: 92_000,
      completedWords: 51,
      strayKeys: 0,
      keystrokeLog: [
        { t: 90, kind: 'char', char: 's', correct: true },
        { t: 180, kind: 'char', char: 'k', correct: true },
        { t: 270, kind: 'char', char: 'y', correct: true },
      ],
    });

    expect(r3.pbDelta.isNewPersonalBest).toBe(true);
    expect(r3.pbDelta.scoreDelta).toBe(950);
    expect(r3.pbDelta.wpmDelta).toBe(6.5);
    expect(r3.pbDelta.accuracyDelta).toBe(1.9);
    expect(r3.state.personalBests[slot]?.runId).toBe('run-3');
    expect(r3.state.pbGhosts[slot]?.runId).toBe('run-3');

    // Hard difficulty maintains an independent PB slot.
    const rHard = recordArcadeRun(r3.state, {
      runId: 'run-hard-1',
      ownerId: 'alice',
      gameId: 'word-invaders',
      difficulty: 'hard',
      finishedAt: 1_760_000_300_000,
      score: 2_800,
      wpm: 71.0,
      accuracy: 94.0,
      elapsedMs: 70_000,
      completedWords: 28,
      strayKeys: 1,
    });
    expect(rHard.pbDelta.isFirstRun).toBe(true);
    expect(rHard.state.personalBests[pbSlotKey('word-invaders', 'hard')]?.score).toBe(2_800);
    expect(rHard.state.personalBests[slot]?.score).toBe(5_150);
  });

  it('enforces strict owner isolation across localStorage fallback, memory fallback, and signed-in sync hooks', async () => {
    const sharedStorage = createMockStorage();

    await saveArcadeRun(
      'alice',
      {
        runId: 'alice-1',
        ownerId: 'alice',
        gameId: 'ghost-gp',
        difficulty: 'normal',
        finishedAt: 1_760_010_000_000,
        score: 6_400,
        wpm: 88.2,
        accuracy: 96.4,
        elapsedMs: 60_000,
        completedWords: 60,
        strayKeys: 0,
      },
      { storage: sharedStorage, disableIndexedDb: true },
    );

    await saveArcadeRun(
      'bob',
      {
        runId: 'bob-1',
        ownerId: 'bob',
        gameId: 'ghost-gp',
        difficulty: 'normal',
        finishedAt: 1_760_010_050_000,
        score: 3_100,
        wpm: 52.0,
        accuracy: 91.5,
        elapsedMs: 60_000,
        completedWords: 32,
        strayKeys: 3,
      },
      { storage: sharedStorage, disableIndexedDb: true },
    );

    const aliceRead = await readArcadeProgression('alice', {
      storage: sharedStorage,
      disableIndexedDb: true,
    });
    const bobRead = await readArcadeProgression('bob', {
      storage: sharedStorage,
      disableIndexedDb: true,
    });

    expect(aliceRead.backend).toBe('localstorage');
    expect(aliceRead.state.personalBests['ghost-gp:normal']?.score).toBe(6_400);
    expect(bobRead.state.personalBests['ghost-gp:normal']?.score).toBe(3_100);

    // Cross-owner run write throws immediately.
    expect(() =>
      recordArcadeRun(aliceRead.state, {
        runId: 'spoof-1',
        ownerId: 'bob',
        gameId: 'ghost-gp',
        difficulty: 'normal',
        finishedAt: 1_760_020_000_000,
        score: 9_999,
        wpm: 99,
        accuracy: 99,
        elapsedMs: 60_000,
        completedWords: 90,
        strayKeys: 0,
      }),
    ).toThrow(/owner mismatch/i);

    // Signed-in sync hook reconciles higher remote PB and rejects mismatched owner payloads.
    let pushedPayload: ArcadeProgressionState | null = null;
    const remoteState = recordArcadeRun(createEmptyArcadeProgression('alice'), {
      runId: 'alice-cloud-pb',
      ownerId: 'alice',
      gameId: 'ghost-gp',
      difficulty: 'normal',
      finishedAt: 1_760_015_000_000,
      score: 7_250,
      wpm: 94.0,
      accuracy: 97.6,
      elapsedMs: 58_000,
      completedWords: 68,
      strayKeys: 0,
    }).state;

    const adapter: ArcadeProgressionSyncAdapter = {
      pull: async () => remoteState,
      push: async (_owner, state) => {
        pushedPayload = state;
        return { syncedAt: 1_760_030_000_000 };
      },
    };

    const synced = await syncArcadeProgression('alice', adapter, {
      storage: sharedStorage,
      disableIndexedDb: true,
    });
    expect(synced.synced).toBe(true);
    expect(synced.state.lastSyncedAt).toBe(1_760_030_000_000);
    expect(synced.state.personalBests['ghost-gp:normal']?.score).toBe(7_250);
    expect(pushedPayload?.runHistory).toHaveLength(2);

    expect(() => mergeArcadeProgressionStates(aliceRead.state, bobRead.state)).toThrow(
      /different owners/i,
    );
  });

  it('produces identical deterministic Daily Gauntlet UTC seeds and 3-stage word sequences across two clients', () => {
    const clientASeed = dailyGauntletSeed('2026-11-24');
    const clientBSeed = dailyGauntletSeed('2026-11-24');
    const nextDaySeed = dailyGauntletSeed('2026-11-25');

    expect(clientASeed).toHaveLength(64);
    expect(clientASeed).toBe(clientBSeed);
    expect(clientASeed).not.toBe(nextDaySeed);

    const clientAStages = buildDailyGauntletStages('2026-11-24');
    const clientBStages = buildDailyGauntletStages('2026-11-24');
    expect(clientAStages).toEqual(clientBStages);
    expect(clientAStages.stages.accuracy.length).toBeGreaterThan(10);
    expect(clientAStages.stages.speed.length).toBeGreaterThan(10);
    expect(clientAStages.stages.survival.length).toBeGreaterThan(10);

    expect(() => dailyGauntletSeed('2026-02-30')).toThrow(/Invalid UTC/i);
  });

  it('consumes at most 1 free streak-freeze per ISO week, resets in the next ISO week, and uses zero guilt copy', () => {
    // 2026-11-23 is Monday of ISO week 2026-W48.
    expect(isoWeekKey('2026-11-23')).toBe('2026-W48');
    expect(isoWeekKey('2026-11-29')).toBe('2026-W48');
    expect(isoWeekKey('2026-11-30')).toBe('2026-W49');

    let streak = emptyDailyGauntletStreak();
    expect(streak.notificationsEnabled).toBe(false);
    expect(streak.freezesRemainingThisWeek).toBe(1);

    // Monday 2026-11-23 -> Day 1
    streak = advanceDailyGauntletStreak(streak, '2026-11-23');
    expect(streak.currentStreak).toBe(1);
    expect(streak.freezesRemainingThisWeek).toBe(1);

    // Miss Tuesday 2026-11-24, complete Wednesday 2026-11-25 -> 2026-W48 free freeze protects streak!
    streak = advanceDailyGauntletStreak(streak, '2026-11-25');
    expect(streak.currentStreak).toBe(2);
    expect(streak.frozenUtcDates).toEqual(['2026-11-24']);
    expect(streak.usedFreezeIsoWeeks).toEqual(['2026-W48']);
    expect(streak.freezesRemainingThisWeek).toBe(0);

    // Complete Thursday 2026-11-26 -> Day 3 (still 0 freezes remaining in W48)
    streak = advanceDailyGauntletStreak(streak, '2026-11-26');
    expect(streak.currentStreak).toBe(3);
    expect(streak.freezesRemainingThisWeek).toBe(0);

    // Miss Friday 2026-11-27 in SAME week W48, complete Saturday 2026-11-28 -> no second freeze in W48; resets to 1 calmly.
    streak = advanceDailyGauntletStreak(streak, '2026-11-28');
    expect(streak.currentStreak).toBe(1);
    expect(streak.longestStreak).toBe(3);
    expect(streak.statusMessage).toBe('Day 1 recorded.');
    expect(streak.statusMessage).not.toMatch(/lost|shame|broken|failed|missed out/i);

    // Advance into Sunday 2026-11-29 (Day 2) and Monday 2026-11-30 (ISO week 2026-W49 -> freeze resets to 1!).
    streak = advanceDailyGauntletStreak(streak, '2026-11-29');
    expect(streak.currentStreak).toBe(2);
    expect(freezesRemainingForUtcDate(streak, '2026-11-30')).toBe(1);

    streak = advanceDailyGauntletStreak(streak, '2026-11-30');
    expect(streak.currentStreak).toBe(3);
    expect(streak.freezesRemainingThisWeek).toBe(1);

    // Miss Tuesday 2026-12-01 in W49, complete Wednesday 2026-12-02 -> W49's fresh freeze protects streak!
    streak = advanceDailyGauntletStreak(streak, '2026-12-02');
    expect(streak.currentStreak).toBe(4);
    expect(streak.longestStreak).toBe(4);
    expect(streak.freezesRemainingThisWeek).toBe(0);
    expect(streak.notificationsEnabled).toBe(false);
  });

  it('computes 7-day vs prior-7-day weekly summary accuracy and weakest-key trends and unlocks skill/learning achievements', () => {
    const dayMs = 86_400_000;
    const now = 1_765_000_000_000;
    let state = createEmptyArcadeProgression('alice');

    // Prior 7-day window (10 days ago): lower overall accuracy (91.5%) and weak 'q' (12/20 = 60%), 'z' (15/20 = 75%).
    state = recordArcadeRun(state, {
      runId: 'prior-1',
      ownerId: 'alice',
      gameId: 'word-invaders',
      difficulty: 'normal',
      finishedAt: now - 10 * dayMs,
      score: 3_000,
      wpm: 62,
      accuracy: 91.5,
      elapsedMs: 80_000,
      completedWords: 32,
      strayKeys: 2,
      perKeyStats: {
        q: { attempts: 20, correct: 12 },
        z: { attempts: 20, correct: 15 },
        e: { attempts: 60, correct: 59 },
      },
    }).state;

    // Current 7-day window (2 days ago): raised 'q' to 19/20 = 95%+, 105 words with 0 stray keys, Wave 10 clean!
    const skillRes = recordArcadeRun(state, {
      runId: 'curr-1',
      ownerId: 'alice',
      gameId: 'word-invaders',
      difficulty: 'normal',
      finishedAt: now - 2 * dayMs,
      score: 8_400,
      wpm: 79,
      accuracy: 96.8,
      elapsedMs: 120_000,
      completedWords: 105,
      strayKeys: 0,
      maxWaveClearedCleanly: 10,
      perKeyStats: {
        q: { attempts: 20, correct: 19 }, // 95.0% -> unlocks weakest-key-95!
        z: { attempts: 20, correct: 17 }, // 85.0% -> +10% improving trend!
        e: { attempts: 80, correct: 79 },
      },
    });
    state = skillRes.state;

    expect(skillRes.newlyUnlockedAchievements.map((a) => a.id).sort()).toEqual([
      'clean-100-words',
      'wave-10-clean',
      'weakest-key-95',
    ]);

    // Daily Gauntlet 3-stage completion + Ghost GP beat own PB ghost
    state = recordArcadeRun(state, {
      runId: 'dg-3stage',
      ownerId: 'alice',
      gameId: 'daily-gauntlet',
      difficulty: 'normal',
      finishedAt: now - 1 * dayMs,
      utcDate: '2026-12-05',
      score: 5_500,
      wpm: 76,
      accuracy: 96.2,
      elapsedMs: 90_000,
      completedWords: 64,
      strayKeys: 0,
      dailyStagesCompleted: 3,
    }).state;

    state = recordArcadeRun(state, {
      runId: 'gp-1',
      ownerId: 'alice',
      gameId: 'ghost-gp',
      difficulty: 'normal',
      finishedAt: now - 12 * 3_600_000,
      score: 4_800,
      wpm: 74,
      accuracy: 95.0,
      elapsedMs: 60_000,
      completedWords: 45,
      strayKeys: 1,
      keystrokeLog: [{ t: 100, kind: 'char', char: 't', correct: true }],
    }).state;

    const gpBeat = recordArcadeRun(state, {
      runId: 'gp-2',
      ownerId: 'alice',
      gameId: 'ghost-gp',
      difficulty: 'normal',
      finishedAt: now - 3_600_000,
      score: 5_300,
      wpm: 81,
      accuracy: 97.2,
      elapsedMs: 56_000,
      completedWords: 45,
      strayKeys: 0,
    });
    state = gpBeat.state;

    expect(Object.keys(state.achievements).sort()).toEqual(
      ARCADE_ACHIEVEMENTS.map((a) => a.id).sort(),
    );
    // Verify every shipped achievement is skill or learning — zero grind-only categories.
    expect(ARCADE_ACHIEVEMENTS.every((a) => a.category === 'skill' || a.category === 'learning')).toBe(
      true,
    );

    const summary = computeWeeklyArcadeSummary(state, now, 5);
    expect(summary.prior7Days.runCount).toBe(1);
    expect(summary.current7Days.runCount).toBe(4);
    expect(summary.accuracyDelta).toBeGreaterThan(4.0);
    expect(summary.accuracyTrend).toBe('improving');

    const zTrend = summary.weakestKeysTrend.find((entry) => entry.key === 'z');
    expect(zTrend).toBeDefined();
    expect(zTrend!.currentAccuracy).toBe(85);
    expect(zTrend!.priorAccuracy).toBe(75);
    expect(zTrend!.accuracyDelta).toBe(10);
    expect(zTrend!.trend).toBe('improving');
  });

  it('maps Studio and season unlocks into purely cosmetic loadouts that never alter hitboxes, speed, or metrics', () => {
    const profile = emptyProfile('alice', 'local');
    profile.cosmetics.push('theme-aurora', 'caret-beam', 'keycap-outline', 'banner-dawn');
    profile.equipped = 'theme-aurora';
    const season = seasonForDate('2026-11-24');
    profile.weeklyXp[season.weeks[0]] = 1_200; // Unlocks season tiers 1 & 2 (>= 1000 XP)

    saveSeasonBanner(profile, '2026-11-24', 2);
    savePracticeStyle('alice', { keycaps: 'outline', ripple: true });

    const equippedLoadout = resolveArcadeCosmeticLoadout({
      ownerId: 'alice',
      profile,
      utcDate: '2026-11-24',
      preferences: {
        turretSkin: 'season-crest',
        shotTrail: 'beam-amber',
        labelPlateStyle: 'dawn-plate',
      },
    });

    expect(equippedLoadout.turretSkin).toBe('season-crest');
    expect(equippedLoadout.shotTrail).toBe('beam-amber');
    expect(equippedLoadout.labelPlateStyle).toBe('dawn-plate');
    expect(equippedLoadout.seasonBannerTier).toBe(2);
    expect(equippedLoadout.invariance).toEqual(COSMETIC_INVARIANCE);

    // Unowned cosmetic requests fall back cleanly to default instrument visuals.
    const defaultProfile = emptyProfile('bob', 'local');
    const unownedLoadout = resolveArcadeCosmeticLoadout({
      ownerId: 'bob',
      profile: defaultProfile,
      utcDate: '2026-11-24',
      preferences: {
        turretSkin: 'rose-quartz',
        shotTrail: 'rose-trace',
        labelPlateStyle: 'dawn-plate',
      },
    });
    expect(unownedLoadout.turretSkin).toBe('vector-classic');
    expect(unownedLoadout.shotTrail).toBe('ion-line');
    expect(unownedLoadout.labelPlateStyle).toBe('matte-instrument');

    // Gameplay parameters and metrics remain bit-identical across any cosmetic loadout.
    const baseGameplay = {
      hitboxRadius: 14,
      speed: 0.085,
      spawnIntervalMs: 1_650,
      wpm: 84.3,
      accuracy: 96.4,
    };
    expect(applyCosmeticLoadoutToGameplay(baseGameplay, equippedLoadout)).toEqual(baseGameplay);
    expect(applyCosmeticLoadoutToGameplay(baseGameplay, unownedLoadout)).toEqual(baseGameplay);

    clearSeasonBanners('alice');
    clearPracticeStyle('alice');
  });

  it('syncs signed-in PB + ghost replays via /preferences with optimistic-lock conflict retry, offline fallback, and guest isolation', async () => {
    const storage = createMockStorage();
    let cloudVersion = 2;
    let cloudPrefs: Record<string, unknown> = { theme: 'sparow-dark' };
    let conflictNextPost = true;
    const apiCalls: Array<{ method: string; path: string; body?: unknown }> = [];

    // Seed an existing PB on Device B in the cloud
    const deviceBState = recordArcadeRun(createEmptyArcadeProgression('user-42'), {
      runId: 'device-b-pb',
      ownerId: 'user-42',
      gameId: 'word-invaders',
      difficulty: 'normal',
      finishedAt: 1_760_100_000_000,
      score: 12_400,
      wpm: 88.5,
      accuracy: 97.2,
      elapsedMs: 45_000,
      completedWords: 62,
      strayKeys: 0,
      keystrokeLog: [
        { t: 0, kind: 'char', char: 's', correct: true },
        { t: 90, kind: 'char', char: 'h', correct: true },
      ],
    }).state;
    cloudPrefs.arcadeProgression = deviceBState;

    const mockApi = async <T>(
      path: string,
      options: { method?: string; body?: unknown; expectedOwner?: string } = {},
    ): Promise<T> => {
      const method = options.method ?? 'GET';
      apiCalls.push({ method, path, body: options.body });
      if (method === 'GET') {
        return {
          ownerId: options.expectedOwner ?? 'user-42',
          preferences: structuredClone(cloudPrefs),
          version: cloudVersion,
        } as T;
      }
      const reqBody = options.body as {
        expectedVersion: number;
        patch: Record<string, unknown>;
      };
      if (conflictNextPost) {
        conflictNextPost = false;
        cloudVersion += 1;
        // Concurrent update arrived on another tab/device
        const concurrentGhostGp = recordArcadeRun(
          cloudPrefs.arcadeProgression as ArcadeProgressionState,
          {
            runId: 'concurrent-ghost-pb',
            ownerId: 'user-42',
            gameId: 'ghost-gp',
            difficulty: 'hard',
            finishedAt: 1_760_105_000_000,
            score: 8_900,
            wpm: 102.4,
            accuracy: 98.1,
            elapsedMs: 38_000,
            completedWords: 54,
            strayKeys: 0,
            keystrokeLog: [{ t: 0, kind: 'char', char: 'r', correct: true }],
          },
        ).state;
        cloudPrefs = { ...cloudPrefs, arcadeProgression: concurrentGhostGp };
        return {
          ownerId: 'user-42',
          preferences: structuredClone(cloudPrefs),
          version: cloudVersion,
          conflict: true,
        } as T;
      }
      expect(reqBody.expectedVersion).toBe(cloudVersion);
      cloudVersion += 1;
      if (reqBody.patch.arcadeProgression === null) {
        delete cloudPrefs.arcadeProgression;
      } else {
        cloudPrefs = { ...cloudPrefs, ...reqBody.patch };
      }
      return {
        ownerId: 'user-42',
        preferences: structuredClone(cloudPrefs),
        version: cloudVersion,
        conflict: false,
      } as T;
    };

    const backendAdapter = createBackendArcadeSyncAdapter(mockApi);

    // Guest never calls the backend API
    expect(await backendAdapter.pull('guest')).toBeNull();
    expect(apiCalls).toHaveLength(0);

    // Save a new local run on Device A with syncAdapter attached (triggers conflict + retry merge)
    const saved = await saveArcadeRun(
      'user-42',
      {
        runId: 'device-a-lava-pb',
        ownerId: 'user-42',
        gameId: 'lava-rise',
        difficulty: 'normal',
        finishedAt: 1_760_110_000_000,
        score: 9_500,
        wpm: 81.2,
        accuracy: 96.5,
        elapsedMs: 50_000,
        completedWords: 48,
        strayKeys: 1,
        keystrokeLog: Array.from({ length: 2400 }, (_, idx) => ({
          t: idx * 20,
          kind: 'char' as const,
          char: 'a',
          correct: true,
        })),
      },
      {
        storage,
        disableIndexedDb: true,
        syncAdapter: backendAdapter,
      },
    );

    expect(saved.synced).toBe(true);
    const syncedCloud = cloudPrefs.arcadeProgression as ArcadeProgressionState;
    expect(syncedCloud.personalBests['word-invaders:normal']?.score).toBe(12_400);
    expect(syncedCloud.personalBests['ghost-gp:hard']?.score).toBe(8_900);
    expect(syncedCloud.personalBests['lava-rise:normal']?.score).toBe(9_500);
    // Ghost log compacted cleanly to <= 2000 samples for cloud envelope
    expect(syncedCloud.pbGhosts['lava-rise:normal']?.keystrokeLog).toHaveLength(2000);
    expect(compactCloudArcadeProgression(saved.state).dailyStreak.notificationsEnabled).toBe(false);

    // Offline fallback retains local storage state without throwing
    const offlineAdapter = createBackendArcadeSyncAdapter(async () => {
      throw new Error('Network unreachable');
    });
    const offlineRes = await saveArcadeRun(
      'user-42',
      {
        runId: 'offline-run',
        ownerId: 'user-42',
        gameId: 'snake-words',
        difficulty: 'normal',
        finishedAt: 1_760_120_000_000,
        score: 4_200,
        wpm: 72.0,
        accuracy: 95.0,
        elapsedMs: 30_000,
        completedWords: 30,
        strayKeys: 0,
      },
      {
        storage,
        disableIndexedDb: true,
        syncAdapter: offlineAdapter,
      },
    );
    expect(offlineRes.synced).toBe(false);
    expect(offlineRes.state.personalBests['snake-words:normal']?.score).toBe(4_200);

    // Clearing backend progression sends patch: { arcadeProgression: null }
    await clearBackendArcadeProgression('user-42', mockApi);
    expect(cloudPrefs.arcadeProgression).toBeUndefined();
  });
});
