import { computeMedian } from '@/domain/metrics/canonical';
import type { InputProvenance, SessionSnapshot } from '@/lib/typing-core';
import { graphemes } from '@/lib/typing-core/transcript';
import { FlowDirector, type PressureDecomposition } from '../director/flow-director';
import { getLanguageWordTiers, pickAdaptiveWord, type WordRunMode, type WordTier } from '../director/word-tiers';
import {
  MODE_INPUT_POLICIES,
  resolveMatchedGrapheme,
  type InputIntent,
  type MatchOptions,
} from '../input/intents';
import { GAME_LAYOUTS, areCharsPhysicallyAdjacent, normalizeLayoutId } from '../input/layouts';
import { difficultyIndex, gameDefinition, ORIGINAL_WORDS } from '../modes/catalog';
import { dailyGauntletChallenge, resolveDailyGauntletStage, utcDate } from '../modes/daily';
import { BOT_NAMES, botUnits, buildGhostTrack, ghostPassageWords, ghostUnits, type GhostTrack } from '../modes/ghost';
import { CanonicalGameBridge } from './canonical-bridge';
import { EntityPool, remainingWord } from './entities';
import { SeededRandom } from './random';
import {
  ARCADE_VERSION,
  type ArcadeView,
  type Entity,
  type EntityKind,
  type GameEvent,
  type GameEvidence,
  type GameOptions,
  type Powerup,
} from './types';

type BossMechanic = 'normal' | 'reversed' | 'no-backspace' | 'finisher';

interface PendingBossTelegraph {
  mechanic: BossMechanic;
  label: string;
  announcedAt: number;
  activateAt: number;
}

const SNAKE_DIRECTION_SYNONYMS: Readonly<Record<string, 'up' | 'down' | 'left' | 'right'>> = {
  up: 'up',
  down: 'down',
  left: 'left',
  right: 'right',
  rise: 'up',
  drop: 'down',
  west: 'left',
  east: 'right',
};

const SNAKE_VECTORS: Readonly<Record<'up' | 'down' | 'left' | 'right', readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

const KEY_TOWER_COMMANDS: readonly string[] = [
  'lane1',
  'left',
  'lane2',
  'mid',
  'lane3',
  'right',
  'ready',
  'skip',
];

const MISSILE_LETTERS: readonly string[] = 'abcdefghjklmnoprstuvwxyz'.split('');
const BOSS_TELEGRAPH_LEAD_MS = 1_500;

/** Original local arcade simulation. Display scores never enter typing metrics. */
/** Minimum gap between floor top-up spawns so targets never arrive in a burst. */
const MIN_FLOOR_SPAWN_GAP_MS = 650;

export class ArcadeMachine {
  static readonly maxAttempts = 20_000;
  readonly pool: EntityPool;
  readonly bridge: CanonicalGameBridge;
  readonly random: SeededRandom;
  readonly director: FlowDirector;
  readonly runMode: 'casual' | 'ranked' | 'practice';
  readonly events: GameEvent[] = [];
  phase: ArcadeView['phase'] = 'ready';
  score = 0; words = 0; hull = 3; combo = 0; peakCombo = 0; wave = 1; scrap = 0;
  towers = [0, 0, 0]; powerups = { slow: 0, bomb: 0, shield: 0 };
  lockedId: number | null = null;
  notice = 'Type a matching first letter to select a word.';
  outcome = ''; actualKey = ''; incorrectKey = false;
  rhythmCombo = 0;
  rhythmJudgement: ArcadeView['rhythmJudgement'] = null;
  lava = 0; heatShield = 0; platforms = 0;
  snake = [{ x: 5, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 5 }];
  direction = 'right'; ghost: GhostTrack | null = null;
  readonly snakeFood = { x: 7, y: 5, word: 'right' };
  private snakeRouteQueue: ('up' | 'down' | 'left' | 'right')[] = [];
  private nextSpawn = 0; private slowUntil = 0; private nextSnake = 0;
  private rhythmMeasureIndex = 0; private sequenceWord = 0; private streak = 0;
  private comboUntil = 0; private evidence: GameEvidence | null = null;
  private shieldCharges = 0;
  private readonly level: number; private readonly deck: string[];
  private recentAttempts: { at: number; correct: boolean }[] = [];
  private elapsed = 0;
  private startedMono: number | null = null;
  private pausedTotal = 0;
  hitCount = 0; lastHitX = 0.5; lastHitY = 0.5;
  strayCount = 0; lastStrayAt = -1000;
  empCharges = 0; empsUsed = 0;
  private readonly intentQueue: InputIntent[] = [];
  visualTracks: { name: string; progress: number; ghost?: boolean }[] = [];
  visualNitro = false; visualDraft = false;
  private nitroUntil = 0;
  private upgradeUntil = 0;
  private lastFloorSpawnAt = Number.NEGATIVE_INFINITY;
  private intermissionBuffer = '';
  private baseScore = 0;
  private waveAccuracyFactor = 1;
  private lastBossWave = 0;
  private readonly carrierNextMissile = new Map<number, number>();
  private readonly upcomingQueue: string[] = [];
  private readonly recentSpawnedWords: string[] = [];
  private readonly missedWordsList: string[] = [];
  private readonly lockLatenciesMs: number[] = [];
  private readonly keyTelemetry = new Map<string, { attempts: number; errors: number; latencies: number[] }>();
  private pendingIntentCode: string | null = null;
  private pendingIntentAt: number | null = null;
  private lastKeyEventAt: number | null = null;
  private pendingBossTelegraph: PendingBossTelegraph | null = null;
  private activeBossMechanic: BossMechanic = 'normal';
  private activeBossLabel = '';
  private bossDuelPhase = 1;
  private bossReversedScheduled = false;
  private dailySurvivalMistakes = 0;
  private cachedDecomp: PressureDecomposition;
  private cachedDecompPressure: number;

  constructor(readonly options: GameOptions) {
    if (!options.seed || !options.owner || !options.sessionId) throw new Error('Game identity and seed are required');
    if (!gameDefinition(options.gameId) || !['mission', 'endless'].includes(options.variant)) throw new Error('Unknown game or run variant');
    if (options.medianWpm !== undefined && (!Number.isFinite(options.medianWpm) || options.medianWpm < 5 || options.medianWpm > 500)) throw new Error('The practice baseline must be a finite 5–500 WPM');
    if (options.averageAccuracy !== undefined && (!Number.isFinite(options.averageAccuracy) || options.averageAccuracy < 0 || options.averageAccuracy > 100)) throw new Error('Measured accuracy must be between 0 and 100');
    this.level = difficultyIndex(options.difficulty);
    if (this.level < 0) throw new Error('Unknown difficulty');
    this.runMode = options.runMode ?? (options.practiceNoFail ? 'practice' : 'casual');
    this.random = new SeededRandom(options.seed);
    this.director = new FlowDirector({
      mode: this.runMode,
      variant: options.variant,
      difficulty: options.difficulty,
    });
    this.cachedDecompPressure = this.director.pressure;
    this.cachedDecomp = this.director.snapshot();
    this.pool = new EntityPool(options.mobile ? 18 : 30);
    this.bridge = new CanonicalGameBridge(options);
    if (options.ghost) this.ghost = buildGhostTrack(options.ghost, options.owner, options.wallNow());
    if (options.gameId === 'daily-gauntlet') {
      if (options.dailyText !== undefined) {
        this.deck = options.dailyText.split(/\s+/u).filter(Boolean);
        if (!this.deck.length) throw new Error('Prepare the UTC challenge before starting');
      } else {
        const challenge = dailyGauntletChallenge(utcDate(options.wallNow()));
        this.deck = challenge.text.split(/\s+/u).filter(Boolean);
      }
    } else if (options.gameId === 'ghost-gp') {
      const explicitDeck = (options.dailyText ?? this.ghost?.text ?? '').split(/\s+/u).filter(Boolean);
      this.deck = explicitDeck.length ? explicitDeck : ghostPassageWords(options.seed, options.difficulty);
    } else {
      this.deck = (options.dailyText ?? this.ghost?.text ?? '').split(/\s+/u).filter(Boolean);
    }
    this.empCharges = options.gameId === 'word-invaders' ? 3 : 0;
  }

  get bpm(): number { return [90, 110, 130][this.level]; }
  get canUpgrade(): boolean { return this.options.gameId === 'key-tower' && this.phase === 'playing' && this.elapsed < this.upgradeUntil; }
  get elapsedMs(): number { return this.elapsed; }
  get hasStarted(): boolean { return this.bridge.controller.timingOrigin !== null; }
  get durationMs(): number {
    if (this.options.gameId === 'boss-duel') return 90_000;
    if (this.options.gameId === 'daily-gauntlet' && this.options.variant === 'mission') return [120_000, 90_000, 60_000][this.level];
    return this.options.variant === 'endless' ? 600_000 : 120_000;
  }

  private isSlowModeActive(): boolean {
    return Boolean(this.options.slowMode) && this.runMode !== 'ranked';
  }

  private isNoFailActive(): boolean {
    return Boolean(this.options.practiceNoFail) && this.runMode !== 'ranked';
  }

  private speedScale(): number {
    return this.isSlowModeActive() ? 0.75 : 1;
  }

  start(): void {
    if (this.phase !== 'ready') return;
    this.phase = 'playing';
    this.spawn();
    this.nextSpawn = this.spawnInterval();
  }

  private synchronizeClock(snapshot: SessionSnapshot): void {
    const origin = this.bridge.controller.timingOrigin;
    if (!origin) { this.elapsed = 0; return; }
    this.startedMono = origin.monotonic;
    this.elapsed = snapshot.elapsedMs;
    this.pausedTotal = Math.max(0, snapshot.wallDurationMs - snapshot.elapsedMs);
  }

  private record(type: GameEvent['type'], entityId?: number, value?: string | number): void {
    if (this.events.length < 6000) {
      this.events.push({
        sequence: this.events.length,
        offsetMs: this.elapsed,
        type,
        ...(entityId === undefined ? {} : { entityId }),
        ...(value === undefined ? {} : { value }),
      });
    }
  }

  private recordMissedWord(word: string | undefined): void {
    if (!word) return;
    if (this.missedWordsList.length < 10 && !this.missedWordsList.includes(word)) {
      this.missedWordsList.push(word);
    }
  }

  private recordAttemptKeyTelemetry(
    typed: string,
    expected: string | undefined,
    correct: boolean,
  ): void {
    const layoutSpec = GAME_LAYOUTS[normalizeLayoutId(this.options.keyboardLayout)];
    let keyId: string | null = null;
    if (correct && this.pendingIntentCode) {
      keyId = this.pendingIntentCode;
    } else if (expected) {
      const lowerExp = expected.normalize('NFC').toLowerCase();
      keyId = layoutSpec.charToCode[lowerExp] ?? lowerExp;
    } else if (this.pendingIntentCode) {
      keyId = this.pendingIntentCode;
    } else if (typed) {
      const lowerTyped = typed.normalize('NFC').toLowerCase();
      keyId = layoutSpec.charToCode[lowerTyped] ?? lowerTyped;
    }
    if (!keyId) return;

    let entry = this.keyTelemetry.get(keyId);
    if (!entry) {
      entry = { attempts: 0, errors: 0, latencies: [] };
      this.keyTelemetry.set(keyId, entry);
    }
    entry.attempts++;
    if (!correct) entry.errors++;

    const nowSample = this.pendingIntentAt ?? (this.hasStarted ? this.elapsed : null);
    if (nowSample !== null && Number.isFinite(nowSample)) {
      if (this.lastKeyEventAt !== null && nowSample >= this.lastKeyEventAt) {
        const delta = nowSample - this.lastKeyEventAt;
        if (delta > 0 && delta <= 10_000 && entry.latencies.length < 500) {
          entry.latencies.push(delta);
        }
      }
      this.lastKeyEventAt = nowSample;
    }
  }

  private buildKeyStatsRecord(): Record<string, { attempts: number; errors: number; errorRate: number; medianLatencyMs?: number | null }> {
    const out: Record<string, { attempts: number; errors: number; errorRate: number; medianLatencyMs?: number | null }> = {};
    for (const [keyId, stat] of this.keyTelemetry.entries()) {
      if (stat.attempts <= 0) continue;
      out[keyId] = {
        attempts: stat.attempts,
        errors: stat.errors,
        errorRate: Math.round((stat.errors / stat.attempts) * 10_000) / 10_000,
        medianLatencyMs: computeMedian(stat.latencies),
      };
    }
    return out;
  }

  private computeComboMultiplier(): number {
    return Math.min(3.0, Math.round((1 + 0.1 * Math.floor(this.streak / 10)) * 100) / 100);
  }

  private computeScoreFactors(): { base: number; comboMultiplier: number; accuracyFactor: number } {
    return {
      base: this.baseScore,
      comboMultiplier: this.computeComboMultiplier(),
      accuracyFactor: Math.round(this.waveAccuracyFactor * 1000) / 1000,
    };
  }

  private updateWaveAccuracyFactor(inputAccuracy: number | null): void {
    const raw = (inputAccuracy ?? 100) / 100;
    this.waveAccuracyFactor = Math.max(0.5, Math.min(1.0, raw));
  }

  private directorSnapshot(): PressureDecomposition {
    const p = this.director.pressure;
    if (p !== this.cachedDecompPressure) {
      this.cachedDecompPressure = p;
      this.cachedDecomp = this.director.snapshot();
    }
    return this.cachedDecomp;
  }

  /** Live-target floor for the field games: Easy 1, Normal 2, Hard 3. */
  private minimumLiveTargets(): number { return this.level + 1; }

  private sequential(): boolean { return !['word-invaders', 'key-tower'].includes(this.options.gameId); }

  private spawnInterval(): number {
    const decomp = this.directorSnapshot();
    const rawInterval = Math.max(
      900,
      (4900 - this.level * 700 - Math.min(this.wave, 12) * 100) / Math.max(0.5, decomp.spawnRateMultiplier),
    );
    return rawInterval / this.speedScale();
  }

  private matchOptions(): MatchOptions {
    return { caseSensitive: !!this.options.caseSensitive, strictQuotes: !!this.options.strictQuotes };
  }

  private activeFirstLetters(): string[] {
    const out: string[] = [];
    for (const entity of this.pool.slots) {
      if (!entity.active) continue;
      const next = graphemes(entity.word)[entity.typedProgress ?? 0];
      if (next) out.push(next.toLowerCase());
    }
    return out;
  }

  private pickWordFromPool(candidates: readonly string[]): string {
    const live = this.activeFirstLetters();
    if (!live.length) return this.random.pick(candidates);
    let filtered = candidates;
    if (this.level < 2) {
      const unique = candidates.filter(w => !live.includes(graphemes(w)[0]?.toLowerCase() ?? ''));
      if (unique.length) filtered = unique;
    }
    const nonAdjacent = filtered.filter(w => {
      const first = graphemes(w)[0] ?? '';
      return first && !live.some(other => areCharsPhysicallyAdjacent(first, other, this.options.keyboardLayout));
    });
    if (nonAdjacent.length) filtered = nonAdjacent;
    return this.random.pick(filtered);
  }

  private pickMissileLetter(): string {
    const live = this.activeFirstLetters();
    let pool = MISSILE_LETTERS.filter(ch => !live.includes(ch));
    if (!pool.length) pool = [...MISSILE_LETTERS];
    const nonAdjacent = pool.filter(
      ch => !live.some(other => areCharsPhysicallyAdjacent(ch, other, this.options.keyboardLayout)),
    );
    return this.random.pick(nonAdjacent.length ? nonAdjacent : pool);
  }

  private generateAdaptiveWord(extraRecent: readonly string[] = [], tierOverride?: number): string {
    const decomp = this.directorSnapshot();
    let tier = tierOverride ?? decomp.wordTierFloat;
    if (tierOverride === undefined) {
      if (this.options.averageAccuracy !== undefined) {
        if (this.options.averageAccuracy < 90) tier = 1;
        else if (this.options.averageAccuracy >= 98) tier = Math.max(2, tier);
      } else if (this.level === 2) {
        tier = Math.max(2, tier);
      }
    }
    const wordMode: WordRunMode =
      this.options.gameId === 'daily-gauntlet'
        ? 'daily'
        : this.runMode === 'ranked'
          ? 'ranked'
          : 'casual';
    const trainWeakKeys =
      wordMode === 'casual' &&
      Boolean(this.options.weakKeys?.length) &&
      (this.options.trainWeakKeys ?? true);

    const live = this.activeFirstLetters();
    const requireUnique = this.level < 2;

    // Fast O(1) allocation-free path when weak-key injection is inactive, with full fallback to pickAdaptiveWord
    if (!trainWeakKeys) {
      const clampedTier: WordTier =
        tier <= 1
          ? 1
          : tier >= 4
            ? 4
            : ((this.random.next() < tier - Math.floor(tier) ? Math.ceil(tier) : Math.floor(tier)) as WordTier);
      const tierWords = getLanguageWordTiers('en').tiers[clampedTier];
      if (live.length === 0 && this.recentSpawnedWords.length === 0 && extraRecent.length === 0) {
        const picked = this.random.pick(tierWords);
        this.recentSpawnedWords.push(picked);
        return picked;
      }
      const layout = this.options.keyboardLayout;
      for (let probe = 0; probe < 8; probe++) {
        const candidate = this.random.pick(tierWords);
        if (this.recentSpawnedWords.includes(candidate) || extraRecent.includes(candidate)) continue;
        const first = candidate.charCodeAt(0) <= 122 ? candidate[0].toLowerCase() : graphemes(candidate)[0].toLowerCase();
        if (requireUnique && live.includes(first)) continue;
        let adjacent = false;
        for (let i = 0; i < live.length; i++) {
          if (areCharsPhysicallyAdjacent(first, live[i], layout)) {
            adjacent = true;
            break;
          }
        }
        if (adjacent) continue;
        this.recentSpawnedWords.push(candidate);
        if (this.recentSpawnedWords.length > 16) this.recentSpawnedWords.shift();
        return candidate;
      }
    }

    const chosen = pickAdaptiveWord({
      rng: this.random,
      tier,
      activeFirstLetters: live,
      requireUniqueFirstLetter: requireUnique,
      layoutId: this.options.keyboardLayout,
      avoidAdjacentFirstLetters: true,
      weakKeys: this.options.weakKeys,
      trainWeakKeys,
      mode: wordMode,
      recentWords: [...this.recentSpawnedWords.slice(-5), ...extraRecent],
    });
    this.recentSpawnedWords.push(chosen);
    if (this.recentSpawnedWords.length > 16) this.recentSpawnedWords.shift();
    return chosen;
  }

  private word(): string {
    if (this.deck.length) {
      if (this.options.gameId === 'daily-gauntlet') {
        const stageInfo = resolveDailyGauntletStage(this.sequenceWord % this.deck.length, this.deck.length);
        if (stageInfo.stage !== this.wave) {
          this.wave = stageInfo.stage;
          this.notice = `${stageInfo.label} active.`;
        }
      }
      return this.deck[this.sequenceWord++ % this.deck.length];
    }
    if (this.options.gameId === 'snake-words') {
      const lengthTier =
        this.snake.length >= 18
          ? 4
          : this.snake.length >= 11
            ? 3
            : this.snake.length >= 6
              ? 2
              : 1;
      // Avoid accidental collision with literal direction command keywords on orb words
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = this.generateAdaptiveWord([], lengthTier);
        if (!(candidate in SNAKE_DIRECTION_SYNONYMS)) return candidate;
      }
      return this.pickWordFromPool(ORIGINAL_WORDS.filter(w => !(w in SNAKE_DIRECTION_SYNONYMS)));
    }
    if (this.options.gameId === 'lava-rise') {
      while (this.upcomingQueue.length < 4) {
        this.upcomingQueue.push(this.generateAdaptiveWord(this.upcomingQueue));
      }
      return this.upcomingQueue.shift()!;
    }
    return this.generateAdaptiveWord();
  }

  private scheduleBossTelegraphIfNeeded(): void {
    if (this.options.gameId !== 'boss-duel' || this.pendingBossTelegraph !== null) return;
    if (this.elapsed >= 60_000 && this.bossDuelPhase < 3) {
      this.bossDuelPhase = 3;
      this.wave = 3;
      this.pendingBossTelegraph = {
        mechanic: 'finisher',
        label: 'Phase 3 telegraph: Finisher sequence incoming',
        announcedAt: this.elapsed,
        activateAt: this.elapsed + BOSS_TELEGRAPH_LEAD_MS,
      };
      this.notice = this.pendingBossTelegraph.label;
      return;
    }
    if (this.elapsed >= 30_000 && this.bossDuelPhase < 2) {
      this.bossDuelPhase = 2;
      this.wave = 2;
      this.pendingBossTelegraph = {
        mechanic: 'no-backspace',
        label: 'Phase 2 telegraph: Glitch target incoming — backspace locked',
        announcedAt: this.elapsed,
        activateAt: this.elapsed + BOSS_TELEGRAPH_LEAD_MS,
      };
      this.notice = this.pendingBossTelegraph.label;
      return;
    }
    if (this.elapsed >= 3_000 && !this.bossReversedScheduled) {
      this.bossReversedScheduled = true;
      this.pendingBossTelegraph = {
        mechanic: 'reversed',
        label: 'Phase 1 telegraph: Mirror cipher incoming',
        announcedAt: this.elapsed,
        activateAt: this.elapsed + BOSS_TELEGRAPH_LEAD_MS,
      };
      this.notice = this.pendingBossTelegraph.label;
    }
  }

  private pickInvaderFamily(): EntityKind {
    if (
      this.wave % 5 === 0 &&
      this.lastBossWave !== this.wave &&
      !this.pool.slots.some(entity => entity.active && entity.kind === 'boss')
    ) {
      this.lastBossWave = this.wave;
      return 'boss';
    }
    if (this.wave <= 1) return 'word';
    const unlocked = this.directorSnapshot().unlockedEnemyFamilies;
    const candidates: EntityKind[] = ['word'];
    if (this.wave >= 2 || unlocked.includes('weaver')) candidates.push('weaver');
    if (this.wave >= 3 || unlocked.includes('splitter')) candidates.push('splitter');
    if (this.wave >= 4 || unlocked.includes('shielded')) candidates.push('tank');
    if (this.wave >= 6 || unlocked.includes('carrier')) candidates.push('carrier');
    return this.random.pick(candidates);
  }

  spawnTarget(word?: string, kind: EntityKind = 'word', lane = this.random.integer(0, 2)): Entity | null {
    return this.spawn(word, kind, lane);
  }

  private spawn(word?: string, kind: EntityKind = 'word', lane = this.random.integer(0, 2)): Entity | null {
    if (this.sequential() && this.pool.count) return null;

    if (this.options.gameId === 'word-invaders' && word === undefined && kind === 'word') {
      kind = this.pickInvaderFamily();
    }
    if (this.options.gameId === 'key-tower' && kind === 'word') {
      kind = this.random.pick(
        this.level === 0
          ? (['runner', 'tank', 'splitter'] as const)
          : (['runner', 'tank', 'splitter', 'phantom'] as const),
      );
    }

    let chosen: string;
    if (kind === 'boss' && word === undefined) {
      chosen = 'steady';
    } else if (kind === 'missile' && word === undefined) {
      chosen = this.pickMissileLetter();
    } else if (kind === 'tank' && word === undefined) {
      chosen = this.generateAdaptiveWord([], 3);
    } else if (kind === 'carrier' && word === undefined) {
      chosen = this.generateAdaptiveWord([], 3);
    } else if (this.options.gameId === 'boss-duel' && word === undefined) {
      this.scheduleBossTelegraphIfNeeded();
      if (
        this.pendingBossTelegraph !== null &&
        this.elapsed - this.pendingBossTelegraph.announcedAt >= 1000 &&
        this.elapsed >= this.pendingBossTelegraph.activateAt
      ) {
        const ready = this.pendingBossTelegraph;
        this.pendingBossTelegraph = null;
        this.activeBossMechanic = ready.mechanic;
        if (ready.mechanic === 'no-backspace') {
          kind = 'phantom';
          chosen = this.generateAdaptiveWord([], 2);
          this.activeBossLabel = 'Glitch phrase active: backspace locked (wrong keys rejected)';
        } else if (ready.mechanic === 'finisher') {
          chosen = this.generateAdaptiveWord([], 4);
          this.activeBossLabel = 'Finisher sequence active: complete compound target';
        } else if (ready.mechanic === 'reversed') {
          chosen = this.generateAdaptiveWord([], 2);
          const mirrorHint = graphemes(chosen).slice().reverse().join('');
          this.activeBossLabel = `Mirror cipher active (${mirrorHint} -> ${chosen})`;
        } else {
          chosen = this.generateAdaptiveWord();
          this.activeBossLabel = '';
        }
      } else {
        this.activeBossMechanic = 'normal';
        this.activeBossLabel = '';
        chosen = this.word();
      }
    } else {
      chosen = word ?? this.word();
    }

    if (kind === 'runner' && word === undefined && chosen.length > 4) {
      chosen = this.pickWordFromPool(['arc', 'bay', 'air', 'sun']);
    }

    const baseline = Math.max(10, Math.min(180, this.options.medianWpm ?? 35));
    const decomp = this.directorSnapshot();
    const kindSpeedFactor =
      kind === 'runner'
        ? 1.6
        : kind === 'missile'
          ? 1.35
          : kind === 'carrier' || kind === 'tank'
            ? 0.78
            : 1;
    const speed =
      (0.0225 * [0.8, 1, 1.2][this.level] + this.wave * 0.0005) *
      (baseline / 35) *
      decomp.speedMultiplier *
      kindSpeedFactor *
      this.speedScale();

    let resolvedLane = lane;
    let spawnX: number;
    const slots = this.pool.slots;
    if (this.options.gameId === 'key-tower') {
      let laneMask = 0;
      for (let s = 0; s < slots.length; s++) {
        const ent = slots[s];
        if (ent.active && ent.y < 0.28 && ent.lane >= 0 && ent.lane <= 2) {
          laneMask |= 1 << ent.lane;
        }
      }
      if ((laneMask & (1 << resolvedLane)) !== 0 && laneMask !== 0b111) {
        const clearLanes: number[] = [];
        for (let cl = 0; cl < 3; cl++) {
          if ((laneMask & (1 << cl)) === 0) clearLanes.push(cl);
        }
        resolvedLane = this.random.pick(clearLanes);
      }
      spawnX = (resolvedLane + 0.5) / 3;
    } else if (this.options.gameId === 'word-invaders') {
      spawnX = 0.14 + this.random.next() * 0.72;
      for (let attempt = 0; attempt < 6; attempt++) {
        const candX = attempt === 0 ? spawnX : 0.14 + this.random.next() * 0.72;
        let crowded = false;
        for (let s = 0; s < slots.length; s++) {
          const ent = slots[s];
          if (ent.active && ent.y < 0.30 && Math.abs(ent.x - candX) < 0.22) {
            crowded = true;
            break;
          }
        }
        if (!crowded) {
          spawnX = candX;
          break;
        }
      }
      resolvedLane = Math.min(2, Math.floor(spawnX * 3));
    } else {
      spawnX = 0.14 + this.random.next() * 0.72;
    }
    const entity = this.pool.spawn(chosen, spawnX, resolvedLane, speed, this.elapsed, kind);
    if (!entity) return null;

    if (kind === 'boss') {
      entity.maxShieldHits = 3;
      entity.shieldHits = 3;
    } else if (
      kind === 'tank' &&
      this.options.gameId === 'word-invaders' &&
      this.level > 0 &&
      (this.wave >= 2 || this.director.pressure >= 1.68)
    ) {
      entity.maxShieldHits = 1;
      entity.shieldHits = 1;
    }

    if (kind === 'carrier') {
      this.carrierNextMissile.set(entity.id, this.elapsed + 3200 / this.speedScale());
    }

    if (this.options.gameId === 'rhythm-typing') {
      const measureMs = (60_000 * 4) / this.bpm;
      const minNextIndex = Math.max(
        this.rhythmMeasureIndex + 1,
        Math.ceil((this.elapsed + measureMs - 1e-6) / measureMs),
      );
      this.rhythmMeasureIndex = minNextIndex;
      entity.beatAt = (minNextIndex * 240_000) / this.bpm;
    }

    if (this.options.gameId === 'snake-words') {
      this.placeSnakeOrb(chosen);
    }

    if (this.options.gameId === 'lava-rise') {
      while (this.upcomingQueue.length < 3) {
        this.upcomingQueue.push(this.generateAdaptiveWord([chosen, ...this.upcomingQueue]));
      }
    }

    return entity;
  }

  /**
   * §8.6: Deterministically places the next Snake food orb on a cell not occupied by `this.snake`
   * that is verified reachable via BFS on the 12x12 grid.
   */
  private placeSnakeOrb(word: string): void {
    const blocked = new Set<number>();
    for (const seg of this.snake) {
      blocked.add(seg.y * 12 + seg.x);
    }
    const head = this.snake[0];
    const visited = new Int16Array(144).fill(-1);
    const queue: number[] = [head.y * 12 + head.x];
    visited[head.y * 12 + head.x] = 0;

    const preferred: { x: number; y: number }[] = [];
    const fallback: { x: number; y: number }[] = [];
    const dirs: readonly ('up' | 'down' | 'left' | 'right')[] = ['up', 'down', 'left', 'right'];

    for (let qi = 0; qi < queue.length; qi++) {
      const curr = queue[qi];
      const cx = curr % 12;
      const cy = Math.floor(curr / 12);
      const dist = visited[curr];

      for (const dir of dirs) {
        const [dx, dy] = SNAKE_VECTORS[dir];
        let nx = cx + dx;
        let ny = cy + dy;
        if (this.level === 0) {
          nx = (nx + 12) % 12;
          ny = (ny + 12) % 12;
        } else if (nx < 0 || nx >= 12 || ny < 0 || ny >= 12) {
          continue;
        }
        const nIdx = ny * 12 + nx;
        if (blocked.has(nIdx) || visited[nIdx] !== -1) continue;
        visited[nIdx] = dist + 1;
        queue.push(nIdx);

        // Count free exit neighbors from (nx, ny) so the snake isn't lured into a dead-end pocket
        let exits = 0;
        for (const exitDir of dirs) {
          const [ex, ey] = SNAKE_VECTORS[exitDir];
          let tx = nx + ex;
          let ty = ny + ey;
          if (this.level === 0) {
            tx = (tx + 12) % 12;
            ty = (ty + 12) % 12;
          } else if (tx < 0 || tx >= 12 || ty < 0 || ty >= 12) {
            continue;
          }
          const tIdx = ty * 12 + tx;
          if (!blocked.has(tIdx) || tIdx === head.y * 12 + head.x) exits++;
        }

        if (dist + 1 >= 2 && exits >= 2) {
          preferred.push({ x: nx, y: ny });
        } else {
          fallback.push({ x: nx, y: ny });
        }
      }
    }

    const candidates = preferred.length > 0 ? preferred : fallback;
    if (candidates.length > 0) {
      const picked = this.random.pick(candidates);
      this.snakeFood.x = picked.x;
      this.snakeFood.y = picked.y;
    } else {
      // Grid completely saturated (length >= 144; capped at 120 in normal play)
      this.snakeFood.x = (head.x + 1) % 12;
      this.snakeFood.y = head.y;
    }
    this.snakeFood.word = word;
  }

  /**
   * §8.6: Computes a collision-free shortest path from `this.snake[0]` to `(targetX, targetY)`.
   */
  computeSnakePath(targetX: number, targetY: number): ('up' | 'down' | 'left' | 'right')[] | null {
    const head = this.snake[0];
    if (head.x === targetX && head.y === targetY) return [];

    const blocked = new Set<number>();
    // Tail segment moves forward on next step, so exclude the last segment when length > 2
    const bodyLimit = Math.max(1, this.snake.length - 1);
    for (let i = 0; i < bodyLimit; i++) {
      blocked.add(this.snake[i].y * 12 + this.snake[i].x);
    }

    const parent = new Int16Array(144).fill(-1);
    const parentDir: (('up' | 'down' | 'left' | 'right') | null)[] = Array(144).fill(null);
    const startIdx = head.y * 12 + head.x;
    const goalIdx = targetY * 12 + targetX;
    const queue: number[] = [startIdx];
    parent[startIdx] = startIdx;

    const dirs: readonly ('up' | 'down' | 'left' | 'right')[] = ['up', 'down', 'left', 'right'];
    for (let qi = 0; qi < queue.length; qi++) {
      const curr = queue[qi];
      if (curr === goalIdx) break;
      const cx = curr % 12;
      const cy = Math.floor(curr / 12);
      for (const dir of dirs) {
        const [dx, dy] = SNAKE_VECTORS[dir];
        let nx = cx + dx;
        let ny = cy + dy;
        if (this.level === 0) {
          nx = (nx + 12) % 12;
          ny = (ny + 12) % 12;
        } else if (nx < 0 || nx >= 12 || ny < 0 || ny >= 12) {
          continue;
        }
        const nIdx = ny * 12 + nx;
        if (parent[nIdx] !== -1) continue;
        if (blocked.has(nIdx) && nIdx !== goalIdx) continue;
        parent[nIdx] = curr;
        parentDir[nIdx] = dir;
        queue.push(nIdx);
      }
    }

    if (parent[goalIdx] === -1) return null;
    const route: ('up' | 'down' | 'left' | 'right')[] = [];
    let cursor = goalIdx;
    while (cursor !== startIdx) {
      const dir = parentDir[cursor];
      if (!dir) break;
      route.push(dir);
      cursor = parent[cursor];
    }
    route.reverse();
    return route;
  }

  step(dt: number): void {
    if (this.phase !== 'playing' || !Number.isFinite(dt) || dt < 0) return;
    if (this.startedMono === null) {
      if (!this.hasStarted) return;
      this.synchronizeClock(this.bridge.snapshot());
    }
    if (this.startedMono === null) return;
    const prevElapsed = this.elapsed;
    this.elapsed = Math.max(this.elapsed, this.options.now() - this.startedMono - this.pausedTotal);
    if (this.elapsed >= this.durationMs) { this.finish(); return; }

    this.director.advanceTo(this.elapsed);
    if (this.options.gameId === 'boss-duel') {
      this.scheduleBossTelegraphIfNeeded();
    }

    const slow = this.elapsed < this.slowUntil ? 0.45 : 1;
    const clampedDt = Math.min(dt, 100);
    const prevAgeBase = Math.max(0, prevElapsed);

    for (const entity of this.pool.slots) {
      if (!entity.active) continue;
      entity.prevX = entity.x;
      entity.prevY = entity.y;

      if (this.options.gameId === 'rhythm-typing') {
        entity.y = Math.min(
          0.85,
          0.12 + ((this.elapsed - entity.spawnedAt) / Math.max(1, entity.beatAt - entity.spawnedAt)) * 0.55,
        );
      } else if (!this.sequential()) {
        entity.y += (entity.speed * clampedDt) / 1000 * slow;
        if (entity.kind === 'weaver') {
          const ageNow = Math.max(0, this.elapsed - entity.spawnedAt) / 1000;
          const agePrev = Math.max(0, prevAgeBase - entity.spawnedAt) / 1000;
          const weaveDelta = (Math.sin(ageNow * 2.4 + entity.id) - Math.sin(agePrev * 2.4 + entity.id)) * 0.11;
          entity.x = Math.max(0.1, Math.min(0.9, entity.x + weaveDelta));
        }
        if (entity.kind === 'carrier' && this.options.gameId === 'word-invaders') {
          const dueAt = this.carrierNextMissile.get(entity.id) ?? this.elapsed + 3200;
          if (this.elapsed >= dueAt && entity.y < 0.72 && this.pool.count < this.pool.capacity - 2) {
            this.carrierNextMissile.set(entity.id, this.elapsed + 3200 / this.speedScale());
            const missile = this.spawn(undefined, 'missile', entity.lane);
            if (missile) {
              missile.x = Math.max(0.12, Math.min(0.88, entity.x + (this.random.next() - 0.5) * 0.08));
              missile.y = Math.min(0.82, entity.y + 0.05);
              missile.prevX = missile.x;
              missile.prevY = missile.y;
            }
          }
        }
        if (this.options.gameId === 'key-tower') {
          entity.y -= Math.min(entity.y - 0.08, (this.towers[entity.lane] * 0.002 * dt) / 1000);
        }
        if (entity.y >= 0.95) {
          this.carrierNextMissile.delete(entity.id);
          this.damage(entity.id);
          this.pool.release(entity.id);
        }
      }
    }

    if (!this.sequential() && this.elapsed >= this.nextSpawn && !this.canUpgrade) {
      this.spawn();
      this.nextSpawn = this.elapsed + this.spawnInterval();
    } else if (
      !this.sequential() &&
      !this.canUpgrade &&
      this.pool.count < this.minimumLiveTargets() &&
      this.elapsed - this.lastFloorSpawnAt >= MIN_FLOOR_SPAWN_GAP_MS
    ) {
      // Never leave the playfield empty: top up to a small floor of live targets.
      this.lastFloorSpawnAt = this.elapsed;
      this.spawn();
      this.nextSpawn = Math.max(this.nextSpawn, this.elapsed + this.spawnInterval() * 0.5);
    }
    if (this.options.gameId === 'snake-words' && this.elapsed >= this.nextSnake) {
      this.moveSnake();
      const lengthSpeedBoost = Math.max(0, this.snake.length - 3) * 18;
      const baseSnakeInterval = Math.max(
        180,
        1000 - this.level * 180 - Math.floor(this.words / 5) * 45 - lengthSpeedBoost,
      );
      this.nextSnake = this.elapsed + baseSnakeInterval / this.speedScale();
    }
    if (this.options.gameId === 'lava-rise') {
      this.recentAttempts = this.recentAttempts.filter(attempt => this.elapsed - attempt.at <= 60_000);
      const accuracy = this.recentAttempts.length
        ? this.recentAttempts.filter(attempt => attempt.correct).length / this.recentAttempts.length
        : 1;
      const shieldBuffer = 1 - this.heatShield * 0.55;
      const riseDelta =
        (0.018 + (1 - accuracy) * 0.08 + this.level * 0.004) *
        (dt / 1000) *
        shieldBuffer *
        this.speedScale();
      this.lava = Math.max(0, this.lava + riseDelta);
      this.heatShield = Math.max(0, this.heatShield - (0.012 * dt) / 1000);
      if (this.lava >= 1) {
        if (this.isNoFailActive()) {
          this.lava = 0.9;
          this.notice = 'Practice mode: heat shield held the lava below your ledge.';
        } else {
          this.finish('The lava reached your route. Your measured practice is saved.');
        }
      }
    }
  }

  private damage(id: number): void {
    const entity = this.pool.get(id);
    if (entity) this.recordMissedWord(entity.word);
    if (this.lockedId === id) { this.bridge.submit(); this.lockedId = null; }
    if (this.shieldCharges > 0) {
      this.shieldCharges--;
      this.notice = 'Shield absorbed the impact.';
    } else {
      this.hull = Math.max(0, this.hull - 1);
      this.director.recordHullLoss(this.elapsed, 1, this.wave);
      this.notice = 'One hull point lost. Take your time on the next word.';
      this.record('damage', id);
    }
    if (this.hull === 0) {
      if (this.isNoFailActive()) {
        this.hull = 1;
        this.notice = 'Practice mode: hull stabilized so you can continue practising.';
      } else {
        this.finish('Three hull points spent. Every attempt remains in your report.');
      }
    }
  }

  /** Queue an intent from TypingInputController to be drained deterministically. */
  enqueueIntent(intent: InputIntent): void {
    if (this.intentQueue.length < 256) this.intentQueue.push(intent);
  }

  flushIntents(): boolean | null {
    let lastFeedback: boolean | null = null;
    while (this.intentQueue.length) {
      const feedback = this.handleIntent(this.intentQueue.shift()!);
      if (feedback !== null) lastFeedback = feedback;
    }
    return lastFeedback;
  }

  /**
   * §8.5: Keyboard-only intermission commands for Key Tower ('lane1'/'left', 'lane2'/'mid',
   * 'lane3'/'right', 'ready'/'skip') with 0 canonical typing attempt pollution.
   */
  private handleKeyTowerIntermission(text: string): void {
    for (const rawUnit of graphemes(text)) {
      const ch = rawUnit.normalize('NFC').toLowerCase();
      if (!/^[a-z0-9]$/.test(ch)) continue;
      // One-key shortcuts: 1, 2 or 3 build in that lane when no word command is in progress.
      if (!this.intermissionBuffer && (ch === '1' || ch === '2' || ch === '3')) {
        const lane = Number(ch) - 1;
        if (this.scrap < 15 || this.towers[lane] >= 3) {
          this.notice = `Lane ${ch} needs 15 scrap and can reach level 3. Type ready to launch.`;
        } else {
          this.upgrade(lane);
        }
        continue;
      }
      this.intermissionBuffer += ch;
      if (!KEY_TOWER_COMMANDS.some(cmd => cmd.startsWith(this.intermissionBuffer))) {
        this.intermissionBuffer = KEY_TOWER_COMMANDS.some(cmd => cmd.startsWith(ch)) ? ch : '';
      }
      const cmd = this.intermissionBuffer;
      if (cmd === 'lane1' || cmd === 'left') {
        this.intermissionBuffer = '';
        if (this.scrap < 15 || this.towers[0] >= 3) {
          this.notice = 'Lane 1 upgrade unavailable (15 scrap required, max level 3). Type ready to launch.';
        } else {
          this.upgrade(0);
        }
      } else if (cmd === 'lane2' || cmd === 'mid') {
        this.intermissionBuffer = '';
        if (this.scrap < 15 || this.towers[1] >= 3) {
          this.notice = 'Lane 2 upgrade unavailable (15 scrap required, max level 3). Type ready to launch.';
        } else {
          this.upgrade(1);
        }
      } else if (cmd === 'lane3' || cmd === 'right') {
        this.intermissionBuffer = '';
        if (this.scrap < 15 || this.towers[2] >= 3) {
          this.notice = 'Lane 3 upgrade unavailable (15 scrap required, max level 3). Type ready to launch.';
        } else {
          this.upgrade(2);
        }
      } else if (cmd === 'ready' || cmd === 'skip') {
        this.intermissionBuffer = '';
        this.upgradeUntil = this.elapsed;
        this.spawn();
        this.nextSpawn = this.elapsed + this.spawnInterval();
        this.notice = 'Next wave deployed.';
        return;
      } else if (this.intermissionBuffer) {
        this.notice = `"${this.intermissionBuffer}"… press 1, 2 or 3 to build, or type ready to launch.`;
      }
    }
  }

  handleIntent(intent: InputIntent): boolean | null {
    if (intent.kind === 'rejected' || intent.kind === 'commit') return null;
    if (intent.kind === 'special') {
      if (intent.action === 'pause') { this.pause(); return null; }
      if (intent.action === 'release-lock') { this.releaseLock(); return null; }
      if (intent.action === 'emp') { this.triggerEmp(); return null; }
      return null;
    }
    if (this.canUpgrade) {
      if (intent.kind === 'backspace') {
        const units = graphemes(this.intermissionBuffer);
        this.intermissionBuffer = units.slice(0, -1).join('');
        return null;
      }
      if (intent.kind === 'char') {
        this.handleKeyTowerIntermission(intent.char);
        return null;
      }
      return null;
    }
    if (intent.kind === 'backspace') {
      const policy = MODE_INPUT_POLICIES[this.options.gameId].backspace;
      if (policy === 'disabled') return null;
      if (policy === 'boss-adaptive' && this.pool.get(this.lockedId)?.kind === 'phantom') {
        this.notice = 'Glitch target active: backspace is locked for this word.';
        return null;
      }
      const len = graphemes(this.bridge.draft).length;
      if (len === 0) { this.unlock(); return null; }
      return this.edit(len - 1, len, '', 'keyboard');
    }
    if (intent.kind === 'char') {
      this.pendingIntentCode = intent.code;
      this.pendingIntentAt = intent.t;
      try {
        const len = graphemes(this.bridge.draft).length;
        return this.edit(
          len,
          len,
          intent.char,
          intent.source === 'ime' ? 'composition' : 'keyboard',
          intent.source === 'ime' ? `ime-${intent.t}` : undefined,
        );
      } finally {
        this.pendingIntentCode = null;
        this.pendingIntentAt = null;
      }
    }
    return null;
  }

  /** Null means no insertion was recorded; edits and ignored input stay silent. */
  edit(start: number, end: number, text: string, provenance: InputProvenance = 'keyboard', compositionId?: string): boolean | null {
    if (this.phase !== 'playing') return null;
    const snapshot = this.bridge.snapshot();
    this.synchronizeClock(snapshot);
    if (this.elapsed >= this.durationMs) { this.finish(); return null; }

    if (this.canUpgrade) {
      if (!text && end > start) {
        const units = graphemes(this.intermissionBuffer);
        this.intermissionBuffer = units.slice(0, -1).join('');
        return null;
      }
      if (text) {
        this.handleKeyTowerIntermission(text);
        return null;
      }
      this.notice = 'Between waves: press 1, 2 or 3 to build a tower in that lane, or type ready to launch.';
      return null;
    }

    const inputUnits = graphemes(text);
    if (snapshot.metrics.insertionAttempts + inputUnits.length > ArcadeMachine.maxAttempts) {
      this.finish('The bounded practice log cannot accept this input. Start another run when ready.');
      return null;
    }
    if (!this.pool.count) {
      this.spawn();
    }

    const matchOpts = this.matchOptions();
    if (!this.lockedId && text) {
      const selected = this.pool.target(inputUnits[0], matchOpts);
      if (!selected) {
        const target = this.pool.nearest();
        if (target && !this.bridge.target) this.bridge.assign(remainingWord(target));
        this.synchronizeClock(this.bridge.reject(text, provenance, compositionId));
        for (const attempt of this.bridge.controller.lastInputAttempts) {
          this.recentAttempts.push({ at: this.elapsed, correct: attempt.correct });
          this.director.recordKeystroke(this.elapsed, attempt.correct);
          this.recordAttemptKeyTelemetry(attempt.typed, attempt.expected, attempt.correct);
        }
        this.strayCount++; this.lastStrayAt = this.elapsed;
        this.actualKey = text; this.incorrectKey = true; this.combo = 0; this.streak = 0;
        if (this.options.gameId === 'lava-rise') this.heatShield = Math.max(0, this.heatShield - 0.35);
        if (this.options.gameId === 'rhythm-typing') {
          this.rhythmCombo = 0;
          this.rhythmJudgement = 'miss';
        }
        this.applyDailySurvivalPenalty(this.bridge.controller.lastInputAttempts.length);
        this.notice = `No matching target for ${text}. Attempt recorded.`;
        if (this.bridge.snapshot().metrics.insertionAttempts >= ArcadeMachine.maxAttempts) {
          this.finish('The bounded practice log is full. Start another run when ready.');
        }
        return false;
      }

      // §8.1 Shielded tank: first matching letter breaks shield cleanly via canonical 1-char plate
      if (selected.kind === 'tank' && (selected.shieldHits ?? 0) > 0) {
        const shieldChar = graphemes(remainingWord(selected))[0]!;
        const effectiveFirst = resolveMatchedGrapheme(inputUnits[0], shieldChar, matchOpts).effectiveChar;
        if (this.bridge.target) this.bridge.submit();
        this.bridge.assign(shieldChar);
        this.synchronizeClock(this.bridge.edit(0, 0, effectiveFirst, provenance, compositionId));
        for (const attempt of this.bridge.controller.lastInputAttempts) {
          this.recentAttempts.push({ at: this.elapsed, correct: attempt.correct });
          this.director.recordKeystroke(this.elapsed, attempt.correct);
          this.recordAttemptKeyTelemetry(attempt.typed, attempt.expected, attempt.correct);
          if (attempt.correct) {
            this.hitCount++;
            this.lastHitX = selected.x;
            this.lastHitY = selected.y;
            this.streak++;
          }
        }
        this.bridge.submit();
        selected.shieldHits = Math.max(0, (selected.shieldHits ?? 1) - 1);
        const neededAfterShield = remainingWord(selected);
        this.bridge.assign(neededAfterShield);
        this.lockedId = selected.id;
        const lockLatency = Math.max(0, this.elapsed - selected.spawnedAt);
        this.lockLatenciesMs.push(lockLatency);
        this.director.recordTargetLock(this.elapsed, selected.spawnedAt);
        this.record('lock', selected.id);
        this.actualKey = inputUnits[0];
        this.incorrectKey = false;
        this.notice = 'Shield broken. Finish the exposed hull word.';

        if (inputUnits.length === 1) {
          if (this.bridge.snapshot().metrics.insertionAttempts >= ArcadeMachine.maxAttempts) {
            this.finish('The bounded practice log is full. Start another run when ready.');
          }
          return true;
        }
        // Remaining characters in a multi-character edit continue onto the exposed word
        return this.edit(0, 0, inputUnits.slice(1).join(''), provenance, compositionId);
      }

      const needed = remainingWord(selected);
      if (this.bridge.target !== needed) {
        if (this.bridge.target) this.bridge.submit();
        this.bridge.assign(needed);
      }
      this.lockedId = selected.id;
      const lockLatency = Math.max(0, this.elapsed - selected.spawnedAt);
      this.lockLatenciesMs.push(lockLatency);
      this.director.recordTargetLock(this.elapsed, selected.spawnedAt);
      this.record('lock', selected.id);
    }

    if (!this.lockedId) return null;

    const lockedEntity = this.pool.get(this.lockedId);
    // §8.8: In Boss Duel, 'phantom' (no-backspace glitch) rejects wrong characters rather than buffering
    // them into an un-editable draft so the phase is never unwinnable.
    if (
      this.options.gameId === 'boss-duel' &&
      lockedEntity?.kind === 'phantom' &&
      text &&
      start === end
    ) {
      const targetUnits = graphemes(this.bridge.target);
      const allMatch = inputUnits.every(
        (unit, idx) => resolveMatchedGrapheme(unit, targetUnits[start + idx], matchOpts).matched,
      );
      if (!allMatch) {
        this.synchronizeClock(this.bridge.reject(text, provenance, compositionId));
        for (const attempt of this.bridge.controller.lastInputAttempts) {
          this.recentAttempts.push({ at: this.elapsed, correct: attempt.correct });
          this.director.recordKeystroke(this.elapsed, attempt.correct);
          this.recordAttemptKeyTelemetry(attempt.typed, attempt.expected, attempt.correct);
        }
        this.actualKey = text;
        this.incorrectKey = true;
        this.combo = 0;
        this.streak = 0;
        this.notice = `Glitch deflection on ${text}. Type ${targetUnits[start] ?? 'the next letter'} cleanly.`;
        if (this.bridge.snapshot().metrics.insertionAttempts >= ArcadeMachine.maxAttempts) {
          this.finish('The bounded practice log is full. Start another run when ready.');
        }
        return false;
      }
    }

    let effectiveText = text;
    if (text && start === end) {
      const targetUnits = graphemes(this.bridge.target);
      effectiveText = inputUnits
        .map((unit, idx) => resolveMatchedGrapheme(unit, targetUnits[start + idx], matchOpts).effectiveChar)
        .join('');
    }
    const before = this.bridge.snapshot().metrics.insertionAttempts;
    this.synchronizeClock(this.bridge.edit(start, end, effectiveText, provenance, compositionId));
    const attempts = this.bridge.controller.lastInputAttempts;
    const insertionFeedback = text && attempts.length ? attempts.every(attempt => attempt.correct) : null;
    for (const attempt of attempts) {
      if (attempt.correct) {
        this.hitCount++;
        const hit = this.pool.get(this.lockedId);
        if (hit) { this.lastHitX = hit.x; this.lastHitY = hit.y; }
      }
    }
    const draftUnits = graphemes(this.bridge.draft), expectedUnits = graphemes(this.bridge.target);
    const hasUnfixedDraftError = draftUnits.some((unit, idx) => unit !== expectedUnits[idx]);
    const attemptHadError = !!text && attempts.some(attempt => !attempt.correct);
    this.actualKey = text; this.incorrectKey = attemptHadError || hasUnfixedDraftError;

    if (text) {
      let wrongCount = 0;
      for (const attempt of attempts) {
        this.recentAttempts.push({ at: this.elapsed, correct: attempt.correct });
        this.director.recordKeystroke(this.elapsed, attempt.correct);
        this.recordAttemptKeyTelemetry(attempt.typed, attempt.expected, attempt.correct);
        this.streak = attempt.correct ? this.streak + 1 : 0;
        if (this.options.gameId === 'lava-rise') {
          this.heatShield = attempt.correct
            ? Math.min(1, this.heatShield + 0.05)
            : Math.max(0, this.heatShield - 0.35);
        }
        if (!attempt.correct) wrongCount++;
      }
      if (wrongCount > 0) this.applyDailySurvivalPenalty(wrongCount);
    }

    if (attemptHadError) {
      this.combo = 0;
      if (this.options.gameId === 'rhythm-typing') {
        this.rhythmCombo = 0;
        this.rhythmJudgement = 'miss';
      }
      const mistake = attempts.find(attempt => !attempt.correct);
      this.notice = `Pressed ${mistake?.typed ?? text}. Expected ${mistake?.expected ?? 'word completion'}.`;
    }
    if (this.streak >= 30 && this.elapsed >= this.comboUntil) this.comboUntil = this.elapsed + 20_000;
    if (this.options.gameId === 'ghost-gp' && this.streak > 0 && this.streak % 40 === 0) this.nitroUntil = this.elapsed + 2000;
    if (this.bridge.snapshot().metrics.insertionAttempts < before) throw new Error('Canonical attempts cannot decrease');
    if (this.bridge.snapshot().metrics.insertionAttempts >= ArcadeMachine.maxAttempts) {
      this.finish('The bounded practice log is full. Start another run when ready.');
      return insertionFeedback;
    }
    if (this.bridge.complete) this.completeWord();
    return insertionFeedback;
  }

  private applyDailySurvivalPenalty(wrongCount: number): void {
    if (this.options.gameId !== 'daily-gauntlet' || this.wave < 3 || wrongCount <= 0) return;
    this.dailySurvivalMistakes += wrongCount;
    while (this.dailySurvivalMistakes >= 3) {
      this.dailySurvivalMistakes -= 3;
      this.hull = Math.max(0, this.hull - 1);
      this.record('damage');
      if (this.hull === 0) {
        if (this.isNoFailActive() || this.runMode === 'practice') {
          this.hull = 1;
          this.notice = 'Stage 3 Survival (practice): hull stabilized.';
        } else {
          this.finish('Daily Gauntlet Survival stage breached. Measured progress is saved.');
          return;
        }
      }
    }
  }

  unlock(): void {
    if (this.bridge.draft) return;
    // Backspace after a rejected first letter: nothing is locked, so keep the
    // provisional target instead of abandoning it as an empty, missed word.
    if (!this.lockedId) return;
    if (this.bridge.target) this.bridge.submit();
    if (this.lockedId) this.record('unlock', this.lockedId);
    this.lockedId = null; this.notice = 'Target unlocked. Type a matching first letter.';
  }

  /** §4.3: Release lock even mid-word, preserving typed progress on that target and costing combo. */
  releaseLock(): void {
    if (!this.lockedId) return;
    const entity = this.pool.get(this.lockedId);
    const typedLen = graphemes(this.bridge.draft).length;
    if (entity && typedLen > 0) {
      entity.typedProgress = (entity.typedProgress ?? 0) + typedLen;
    }
    if (this.bridge.target) this.bridge.submit();
    this.record('unlock', this.lockedId);
    this.lockedId = null;
    this.combo = 0;
    this.notice = 'Lock released. Progress kept on target; combo reset.';
  }

  /** §4.2 rule 5 & §8.1: EMP area clear in Word Invaders without inflating WPM or accuracy. */
  triggerEmp(): boolean {
    if (this.options.gameId !== 'word-invaders' || this.phase !== 'playing' || !this.hasStarted || this.empCharges <= 0) return false;
    const candidates = this.pool.slots.filter(entity =>
      entity.active &&
      entity.kind !== 'boss' &&
      entity.y >= 0.12 &&
      (entity.id !== this.lockedId || !this.bridge.draft),
    );
    if (!candidates.length) return false;
    for (const entity of candidates) {
      if (entity.id === this.lockedId) {
        this.bridge.submit();
        this.lockedId = null;
      }
      this.carrierNextMissile.delete(entity.id);
      this.pool.release(entity.id);
    }
    this.empCharges--;
    this.empsUsed++;
    this.record('emp', undefined, candidates.length);
    this.notice = `EMP discharged (${this.empCharges} left). No typing credit was created.`;
    return true;
  }

  private completeWord(): void {
    const entity = this.pool.get(this.lockedId); if (!entity) return;
    const accuracy = this.bridge.currentWordAccuracy;
    this.bridge.submit();
    this.words++;
    this.combo++;
    this.peakCombo = Math.max(this.peakCombo, this.combo);

    const wordBase = graphemes(entity.word).length * 10;
    this.baseScore += wordBase;
    const comboMult = this.computeComboMultiplier();
    this.score += Math.round(wordBase * comboMult * this.waveAccuracyFactor);

    this.record('complete-word', entity.id, entity.word);

    if (this.options.gameId === 'rhythm-typing') {
      const offsetMs = Number.isFinite(this.options.audioOffsetMs) ? (this.options.audioOffsetMs ?? 0) : 0;
      const adjustedElapsed = this.elapsed - offsetMs;
      const deltaMs = Math.abs(adjustedElapsed - entity.beatAt);
      const windowMs = [180, 120, 90][this.level];
      this.rhythmCombo = deltaMs <= windowMs ? this.rhythmCombo + 1 : 0;
      if (deltaMs <= 45 + 1e-6) this.rhythmJudgement = 'perfect';
      else if (deltaMs <= 90 + 1e-6) this.rhythmJudgement = 'great';
      else if (deltaMs <= 135 + 1e-6) this.rhythmJudgement = 'good';
      else {
        this.rhythmJudgement = 'miss';
        this.recordMissedWord(entity.word);
      }
      this.notice = this.rhythmCombo ? 'On the beat. Exact text complete.' : 'Exact text complete. Timing only affects the rhythm combo.';
    } else {
      this.notice = accuracy >= 98 ? 'Clean word. Keep the same rhythm.' : 'Word completed. The original attempts remain counted.';
    }

    if (this.options.gameId === 'ghost-gp' && accuracy < 90) {
      this.notice = 'Sector accuracy below 90%: visible tire wear. Real typed progress and result time are unchanged.';
    }
    if (this.options.gameId === 'key-tower') this.scrap += 5;
    if (this.options.gameId === 'lava-rise') {
      this.platforms++;
      this.lava = Math.max(0, this.lava - 0.08 - this.heatShield * 0.03);
    }
    if (this.options.gameId === 'snake-words') {
      if (entity.word in SNAKE_DIRECTION_SYNONYMS) {
        this.direction = this.snakeDirection(entity.word);
        this.snakeRouteQueue = [];
      } else {
        const route = this.computeSnakePath(this.snakeFood.x, this.snakeFood.y);
        if (route && route.length > 0) {
          this.direction = route[0];
          this.snakeRouteQueue = route.slice(1);
        }
      }
      if (this.snake.length < 120) {
        this.snake.push({ ...this.snake.at(-1)! });
      } else {
        this.finish('A full route. Your snake reached its safe length limit.');
        return;
      }
    }

    if (entity.kind === 'boss') {
      if (accuracy >= 90) {
        entity.phase++;
        entity.shieldHits = Math.max(0, 3 - entity.phase);
      }
      if (entity.phase < 3) {
        entity.word = ['steady', 'signal', 'returns'][entity.phase];
        this.lockedId = null;
        return;
      }
    }

    const split = entity.kind === 'splitter';
    const lane = entity.lane;
    this.carrierNextMissile.delete(entity.id);
    this.pool.release(entity.id);
    this.lockedId = null;

    if (split) {
      const a = this.spawn('arc', 'runner', lane);
      const b = this.spawn('bay', 'runner', (lane + 1) % 3);
      if (this.options.gameId === 'word-invaders') {
        if (a) { a.y = Math.min(0.75, entity.y); a.prevY = a.y; }
        if (b) { b.y = Math.min(0.75, entity.y); b.prevY = b.y; }
      }
    }

    if (this.words % 6 === 0 && this.options.gameId !== 'daily-gauntlet' && this.options.gameId !== 'boss-duel') {
      this.wave++;
      this.director.recordWaveAdvance(this.wave);
      this.updateWaveAccuracyFactor(this.bridge.snapshot().metrics.inputAccuracy);
      this.powerups.slow = Math.min(2, this.powerups.slow + 1);
      if (this.options.gameId === 'key-tower') {
        this.pool.clear();
        this.intermissionBuffer = '';
        this.upgradeUntil = this.elapsed + 5000;
        this.nextSpawn = this.upgradeUntil;
        this.notice = 'Five seconds between waves. Press 1, 2 or 3 to build a tower.';
      }
    }
    if (this.words % 10 === 0) this.powerups.bomb = Math.min(2, this.powerups.bomb + 1);
    if (this.words % 8 === 0) this.powerups.shield = Math.min(2, this.powerups.shield + 1);

    const missionWords =
      this.options.gameId === 'daily-gauntlet'
        ? this.deck.length
        : this.options.gameId === 'ghost-gp' && this.deck.length
          ? this.deck.length
          : this.options.gameId === 'word-invaders'
            ? 36
            : 24;
    if (this.options.gameId !== 'boss-duel' && this.options.variant === 'mission' && this.words >= missionWords) {
      const finishMsg =
        this.options.gameId === 'daily-gauntlet' && this.options.runMode === 'ranked'
          ? 'Mission complete. Your ranked Daily Gauntlet run goes to today’s board.'
          : this.options.gameId === 'daily-gauntlet' && this.options.runMode === 'practice'
            ? 'Mission complete. Daily Gauntlet practice run.'
            : 'Mission complete. Run saved on this device.';
      this.finish(finishMsg);
    } else if (this.sequential()) {
      this.spawn();
    }
  }

  usePowerup(type: Powerup): void {
    if (this.phase !== 'playing' || this.powerups[type] <= 0) return;
    this.powerups[type]--; this.record('powerup', undefined, type);
    if (type === 'slow') this.slowUntil = this.elapsed + 6000;
    if (type === 'bomb') {
      for (const entity of this.pool.slots) {
        if (entity.active && entity.word.length <= 4 && entity.kind !== 'boss') {
          if (entity.id === this.lockedId) { this.bridge.submit(); this.lockedId = null; }
          this.carrierNextMissile.delete(entity.id);
          this.pool.release(entity.id);
          this.score += 10;
        }
      }
    }
    if (type === 'shield') this.shieldCharges = 1;
    this.notice =
      type === 'bomb'
        ? 'Short targets cleared. No typing credit was created.'
        : type === 'slow'
          ? 'Six seconds of slower visual threats.'
          : 'Shield ready for the next impact.';
  }

  upgrade(lane: number): void {
    if (!this.canUpgrade || !Number.isInteger(lane) || lane < 0 || lane > 2 || this.scrap < 15 || this.towers[lane] >= 3) return;
    this.scrap -= 15; this.towers[lane]++; this.record('upgrade', undefined, lane); this.notice = `Lane ${lane + 1} tower upgraded.`;
  }

  private snakeDirection(word: string): string {
    return SNAKE_DIRECTION_SYNONYMS[word] ?? word;
  }

  private isSafeSnakeCell(x: number, y: number): boolean {
    if (this.level > 0 && (x < 0 || y < 0 || x >= 12 || y >= 12)) return false;
    const wx = (x + 12) % 12;
    const wy = (y + 12) % 12;
    const limit = Math.max(1, this.snake.length - 1);
    for (let i = 1; i < limit; i++) {
      if (this.snake[i].x === wx && this.snake[i].y === wy) return false;
    }
    return true;
  }

  private moveSnake(): void {
    if (this.snakeRouteQueue.length > 0) {
      const nextQueued = this.snakeRouteQueue.shift()!;
      const [qx, qy] = SNAKE_VECTORS[nextQueued];
      if (this.isSafeSnakeCell(this.snake[0].x + qx, this.snake[0].y + qy)) {
        this.direction = nextQueued;
      } else {
        const reroute = this.computeSnakePath(this.snakeFood.x, this.snakeFood.y);
        if (reroute && reroute.length > 0) {
          this.direction = reroute[0];
          this.snakeRouteQueue = reroute.slice(1);
        } else {
          this.snakeRouteQueue = [];
        }
      }
    }

    const previous = this.snake[0];
    const dirKey = (this.direction in SNAKE_VECTORS ? this.direction : 'right') as 'up' | 'down' | 'left' | 'right';
    const vector = SNAKE_VECTORS[dirKey];
    let x = previous.x + vector[0];
    let y = previous.y + vector[1];

    if (this.level === 0) {
      x = (x + 12) % 12;
      y = (y + 12) % 12;
    } else if (x < 0 || y < 0 || x >= 12 || y >= 12) {
      this.hull = Math.max(0, this.hull - 1);
      this.direction = x < 0 ? 'right' : x >= 12 ? 'left' : y < 0 ? 'down' : 'up';
      this.snakeRouteQueue = [];
      this.notice = 'Wall contact. A hull point was spent; choose the next turn.';
      if (!this.hull) {
        if (this.isNoFailActive()) {
          this.hull = 1;
          this.notice = 'Practice mode: wall turn recovered.';
        } else {
          this.finish('The route reached its final turn.');
        }
      }
      return;
    }

    if (this.snake.some((part, index) => index > 0 && part.x === x && part.y === y)) {
      if (this.isNoFailActive()) {
        // Choose any open adjacent cell in practice no-fail mode
        for (const alt of ['up', 'down', 'left', 'right'] as const) {
          const [ax, ay] = SNAKE_VECTORS[alt];
          if (this.isSafeSnakeCell(previous.x + ax, previous.y + ay)) {
            this.direction = alt;
            x = (previous.x + ax + 12) % 12;
            y = (previous.y + ay + 12) % 12;
            break;
          }
        }
        if (this.snake.some((part, index) => index > 0 && part.x === x && part.y === y)) return;
      } else {
        this.finish('Your route crossed itself. Try a wider turn.');
        return;
      }
    }

    for (let i = this.snake.length - 1; i > 0; i--) {
      this.snake[i].x = this.snake[i - 1].x;
      this.snake[i].y = this.snake[i - 1].y;
    }
    this.snake[0].x = x;
    this.snake[0].y = y;
  }

  pause(): void {
    if (this.phase !== 'playing') return;
    this.synchronizeClock(this.bridge.pause());
    this.phase = 'paused';
    this.record('pause');
    this.notice = 'Paused. Resume when you are ready.';
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.synchronizeClock(this.bridge.resume());
    this.phase = 'playing';
    this.record('resume');
  }

  discard(): void {
    this.evidence = null;
    this.phase = 'finished';
    this.notice = 'This workspace’s arcade data was cleared. The in-progress run was discarded.';
    this.outcome = this.notice;
  }

  finish(outcome?: string): GameEvidence {
    if (this.evidence) return this.evidence;
    const lockedEntity = this.pool.get(this.lockedId);
    if (lockedEntity && this.bridge.draft && !this.bridge.complete) {
      this.recordMissedWord(lockedEntity.word);
    }
    const session = this.bridge.finish();
    this.elapsed = session.elapsedMs;
    this.updateWaveAccuracyFactor(session.metrics.inputAccuracy);

    const bossUnits = ((this.options.medianWpm ?? 35) * 1.05 * 5 * 90) / 60;
    this.outcome =
      outcome ??
      (this.options.gameId === 'boss-duel'
        ? this.elapsed >= 90_000 &&
          session.metrics.creditedUnits > bossUnits &&
          (session.metrics.inputAccuracy ?? 0) >= 95
          ? 'Duel won: more measured progress and at least 95% accuracy.'
          : this.elapsed < 90_000
            ? 'Duel ended early. A full 90-second attempt is needed for a practice victory.'
            : 'Duel complete. Build accuracy and try the same pace again.'
        : 'Practice complete. Your canonical report is ready.');
    this.phase = 'finished';
    this.record('finish', undefined, this.outcome);

    const scoreFactors = this.computeScoreFactors();
    return (this.evidence = {
      version: ARCADE_VERSION,
      gameId: this.options.gameId,
      difficulty: this.options.difficulty,
      variant: this.options.variant,
      seed: this.options.seed,
      session,
      gameEvents: this.events.slice(),
      score: this.score,
      completedWords: this.words,
      outcome: this.outcome,
      verification: 'local-unverified',
      empsUsed: this.empsUsed,
      strayCount: this.strayCount,
      runMode: this.runMode,
      peakCombo: this.peakCombo,
      missedWords: this.missedWordsList.slice(0, 10),
      medianTimeToLockMs: computeMedian(this.lockLatenciesMs),
      scoreFactors,
      keyStats: this.buildKeyStatsRecord(),
    });
  }

  private resolveBossTelegraphView(): ArcadeView['bossTelegraph'] {
    if (this.options.gameId !== 'boss-duel') return null;
    if (this.pendingBossTelegraph) {
      return {
        label: this.pendingBossTelegraph.label,
        remainingMs: Math.max(0, Math.round(this.pendingBossTelegraph.activateAt - this.elapsed)),
        mechanic: this.pendingBossTelegraph.mechanic,
      };
    }
    if (this.activeBossMechanic !== 'normal') {
      return {
        label: this.activeBossLabel,
        remainingMs: 0,
        mechanic: this.activeBossMechanic,
      };
    }
    return null;
  }

  private resolveUpcomingWords(): readonly string[] {
    if (this.options.gameId === 'lava-rise') {
      return this.upcomingQueue.slice(0, 3);
    }
    if (this.deck.length > 0 && (this.options.gameId === 'ghost-gp' || this.options.gameId === 'daily-gauntlet')) {
      const out: string[] = [];
      for (let i = 0; i < 3; i++) {
        const idx = this.sequenceWord + i;
        if (idx < this.deck.length) out.push(this.deck[idx]);
      }
      return out;
    }
    return [];
  }

  view(): ArcadeView {
    const snapshot = this.bridge.snapshot();
    const deckUnits = this.deck.reduce((sum, w) => sum + graphemes(w).length, 0);
    const totalUnits =
      this.options.gameId === 'ghost-gp' && deckUnits > 0
        ? (this.ghost?.targetUnits ?? deckUnits)
        : (this.ghost?.targetUnits ?? Math.max(120, this.deck.join(' ').length || 500));

    this.synchronizeClock(snapshot);
    const bossUnits = ((this.options.medianWpm ?? 35) * 1.05 * this.elapsed) / 12000;
    const bots = BOT_NAMES.map((name, index) => ({
      name,
      progress: Math.min(
        1,
        botUnits(index, this.elapsed, (this.options.medianWpm ?? 35) * [0.8, 1, 1.2][this.level]) / totalUnits,
      ),
    }));
    const progress = Math.min(1, snapshot.metrics.creditedUnits / totalUnits);
    const instantWpm = this.recentAttempts.filter(attempt => this.elapsed - attempt.at <= 3000 && attempt.correct).length * 4;
    this.visualDraft =
      this.options.gameId === 'ghost-gp' &&
      bots.some(bot => bot.progress > progress && Math.abs(instantWpm - (this.options.medianWpm ?? 35)) <= 5);
    this.visualNitro = this.elapsed < this.nitroUntil;
    this.visualTracks = [
      { name: 'YOU', progress },
      ...(this.ghost
        ? [{ name: 'OWN GHOST', progress: Math.min(1, ghostUnits(this.ghost, this.elapsed) / totalUnits), ghost: true }]
        : []),
      ...bots.map(bot => ({ name: `${bot.name} BOT`, progress: bot.progress })),
    ];

    const beatPeriod = 60_000 / this.bpm;
    const offsetMs = Number.isFinite(this.options.audioOffsetMs) ? (this.options.audioOffsetMs ?? 0) : 0;
    const shiftedBeatTime = this.elapsed - offsetMs;
    const beatPhase = (((shiftedBeatTime % beatPeriod) + beatPeriod) % beatPeriod) / beatPeriod;

    const lockedEntity = this.pool.get(this.lockedId);
    const currentWord =
      lockedEntity?.kind === 'phantom' &&
      this.options.gameId !== 'boss-duel' &&
      this.elapsed - lockedEntity.spawnedAt >= 1500
        ? this.bridge.target.slice(0, 2) + '·'.repeat(Math.max(0, this.bridge.target.length - 2))
        : this.bridge.target;

    return {
      phase: this.phase,
      clockStarted: this.hasStarted,
      elapsedMs: snapshot.elapsedMs,
      words: this.words,
      score: this.score,
      hull: this.hull,
      wave: this.wave,
      combo: this.combo,
      currentWord,
      draft: this.bridge.draft,
      actualKey: this.actualKey,
      incorrectKey: this.incorrectKey,
      accuracy: snapshot.metrics.inputAccuracy,
      wpm: snapshot.metrics.wpm,
      notice: this.notice,
      outcome: this.outcome,
      entities: this.pool.slots.filter(entity => entity.active).map(entity => ({ ...entity })),
      lockedId: this.lockedId,
      beatPhase,
      rhythmCombo: this.rhythmCombo,
      scrap: this.scrap,
      towers: this.towers.slice(),
      lava: this.lava,
      platforms: this.platforms,
      snake: this.snake.map(part => ({ ...part })),
      direction: this.direction,
      bossProgress: Math.min(1, bossUnits / totalUnits),
      playerProgress: progress,
      ghostProgress: this.ghost ? Math.min(1, ghostUnits(this.ghost, this.elapsed) / totalUnits) : null,
      bots,
      powerups: { ...this.powerups },
      empCharges: this.empCharges,
      empsUsed: this.empsUsed,
      strayCount: this.strayCount,
      focusSuggested: snapshot.metrics.insertionAttempts >= 10 && (snapshot.metrics.inputAccuracy ?? 100) < 85,
      evidence: this.evidence,
      peakCombo: this.peakCombo,
      missedWords: this.missedWordsList.slice(0, 10),
      upcomingWords: this.resolveUpcomingWords(),
      heatShield: this.options.gameId === 'lava-rise' ? Math.round(this.heatShield * 1000) / 1000 : 0,
      rhythmJudgement: this.options.gameId === 'rhythm-typing' ? this.rhythmJudgement : null,
      bossTelegraph: this.resolveBossTelegraphView(),
      scoreFactors: this.computeScoreFactors(),
      pressure: Math.round(this.director.pressure * 1000) / 1000,
      snakeOrb:
        this.options.gameId === 'snake-words'
          ? { x: this.snakeFood.x, y: this.snakeFood.y, word: this.snakeFood.word }
          : null,
    };
  }
}
