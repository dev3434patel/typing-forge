import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Footer } from '@/components/layout/Footer';
import { Header } from '@/components/layout/Header';
import { usePreferences } from '@/contexts/PreferencesContext';
import {
  formatAccuracyDisplay,
  formatWpmDisplay,
} from '@/domain/metrics/canonical';
import { useAuth } from '@/hooks/useAuth';
import { useSessionHistory, useTestResults } from '@/hooks/useTestResults';
import { EVIDENCE_TTL_MS } from '@/lib/evidence-policy';
import { getLearningSessions, getWeakLetters } from '@/lib/keybr-engine';
import { arcadeData, arcadeStorageKey } from '../engine/records';
import type {
  Difficulty,
  GameEvidence,
  GameId,
  GameOptions,
  Variant,
} from '../engine/types';
import { DIFFICULTIES, GAMES, gameDefinition } from '../modes/catalog';
import { dailyChallenge, utcDate } from '../modes/daily';
import { isCanonicalReplay } from '../modes/ghost';
import type {
  ArcadeCosmeticLoadout,
  ArcadeProgressionState,
  WeeklyArcadeSummary,
} from '../progression/arcade-progression';
import { GAME_THEME_TOKENS } from '../theme/tokens';
import { GamePreview } from './GamePreview';
import { DailyBoardPanel, type DailySubmitState } from './DailyBoardPanel';
import { dailyGauntletApi, isBackendConfigured, type DailyBoard } from '@/services/php-api';
import { dailyRankedUsed } from './daily-ranked';
import {
  GAME_PRESENTATION,
  formatRelativePlayedAt,
  readRhythmOffsetMs,
} from './game-presentation';
import './arcade.css';

const ArcadePlayer = lazy(() => import('./ArcadePlayer'));
const LazyRhythmCalibration = lazy(() => import('./RhythmCalibration'));
// Level and season plate loads after the hub paints; it reads progression storage anyway.
const ArcadeRankPlate = lazy(() => import('./ArcadeRankPlate').then((module) => ({ default: module.ArcadeRankPlate })));

type RunMode = 'casual' | 'ranked' | 'practice';

function createInitialEmptyProgression(ownerId: string): ArcadeProgressionState {
  return {
    schemaVersion: 1,
    ownerId,
    updatedAt: 0,
    personalBests: {},
    pbGhosts: {},
    runHistory: [],
    historicalWeakKeys: [],
    dailyStreak: {
      currentStreak: 0,
      longestStreak: 0,
      lastCompletedUtcDate: null,
      usedFreezeIsoWeeks: [],
      frozenUtcDates: [],
      freezesRemainingThisWeek: 1,
      notificationsEnabled: false,
      statusMessage: 'Complete a Daily Gauntlet run to start a daily record.',
    },
    achievements: {},
    cosmeticPreferences: {},
    lastSyncedAt: null,
  };
}

const INITIAL_WEEKLY_SUMMARY: WeeklyArcadeSummary = {
  current7Days: { runCount: 0, meanAccuracy: null, medianWpm: null, weakestKeys: [] },
  prior7Days: { runCount: 0, meanAccuracy: null, medianWpm: null, weakestKeys: [] },
  accuracyDelta: null,
  accuracyTrend: 'insufficient_data',
  weakestKeysTrend: [],
};

export default function ArcadePage({
  gameId,
  onCompleted,
}: {
  gameId?: GameId;
  onCompleted?: (evidence: GameEvidence) => void | Promise<void>;
}) {
  const navigate = useNavigate();
  const params = useParams<{ gameId: string }>();
  const definition = gameDefinition(gameId ?? params.gameId);
  const isHubView = !definition && !params.gameId && !gameId;

  const { user } = useAuth();
  const owner = user?.id ?? 'guest';
  const { preferences } = usePreferences();
  const [osReducedMotion, setOsReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setOsReducedMotion(media.matches);
    sync();
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, []);

  const effectiveReducedMotion = preferences.reducedMotion || osReducedMotion;
  const history = useSessionHistory();
  const { saveSession } = useTestResults();

  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [variant, setVariant] = useState<Variant>('mission');
  const [runMode, setRunMode] = useState<RunMode>('casual');
  const [trainWeakKeys, setTrainWeakKeys] = useState(true);
  const [slowMode, setSlowMode] = useState(false);
  const [focus, setFocus] = useState(false);
  const [ghostId, setGhostId] = useState('');
  const [rhythmOffsetMs, setRhythmOffsetMs] = useState(() => readRhythmOffsetMs());
  const [preRunCalibrating, setPreRunCalibrating] = useState(false);
  const [forceTutorialNext, setForceTutorialNext] = useState(false);

  const [active, setActive] = useState<
    Omit<GameOptions, 'now' | 'wallNow' | 'sessionId'> | null
  >(null);
  const [runNumber, setRunNumber] = useState(0);
  const [starting, setStarting] = useState(false);
  // Online Daily Gauntlet: the UTC day whose server-issued words the active run uses.
  const [onlineDailyDate, setOnlineDailyDate] = useState<string | null>(null);
  const [dailySubmit, setDailySubmit] = useState<DailySubmitState>({ kind: 'idle' });
  const [dailyBoard, setDailyBoard] = useState<DailyBoard | null>(null);
  const [dailyBoardRefresh, setDailyBoardRefresh] = useState(0);
  const [error, setError] = useState('');
  const [stored, setStored] = useState(() => ({
    owner,
    result: arcadeData.read(owner),
  }));
  const [progression, setProgression] = useState<ArcadeProgressionState>(() =>
    createInitialEmptyProgression(owner),
  );
  const [weeklySummary, setWeeklySummary] =
    useState<WeeklyArcadeSummary>(INITIAL_WEEKLY_SUMMARY);
  const [cosmetics, setCosmetics] = useState<ArcadeCosmeticLoadout | null>(null);
  const [focusedCardIdx, setFocusedCardIdx] = useState<number>(-1);
  const cardLinksRef = useRef<Array<HTMLAnchorElement | null>>([]);

  const day = utcDate();

  const refreshProgression = useCallback(() => {
    void import('../progression/arcade-progression')
      .then(async (mod) => {
        const res = await mod.readArcadeProgression(owner);
        setProgression(res.state);
        setWeeklySummary(mod.computeWeeklyArcadeSummary(res.state, Date.now()));
        setCosmetics(
          mod.resolveArcadeCosmeticLoadout({
            ownerId: owner,
            utcDate: day,
            preferences: res.state.cosmeticPreferences,
          }),
        );
        const adapter = user ? mod.defaultSignedInArcadeSyncAdapter(owner) : undefined;
        if (adapter) {
          try {
            const synced = await mod.syncArcadeProgression(owner, adapter);
            setProgression(synced.state);
            setWeeklySummary(mod.computeWeeklyArcadeSummary(synced.state, Date.now()));
            setCosmetics(
              mod.resolveArcadeCosmeticLoadout({
                ownerId: owner,
                utcDate: day,
                preferences: synced.state.cosmeticPreferences,
              }),
            );
          } catch {
            // Keep local progression when offline.
          }
        }
      })
      .catch(() => {
        setProgression(createInitialEmptyProgression(owner));
        setWeeklySummary(INITIAL_WEEKLY_SUMMARY);
        setCosmetics(null);
      });
  }, [owner, day, user]);

  useEffect(() => {
    const refresh = () => {
      setStored({ owner, result: arcadeData.read(owner) });
      refreshProgression();
    };
    refresh();
    const stop = arcadeData.subscribe((changedOwner, kind) => {
      if (changedOwner === owner) {
        if (kind === 'clear') {
          void import('../progression/arcade-progression')
            .then(async (mod) => {
              await mod.clearArcadeProgression(owner);
              if (user) {
                await mod.clearBackendArcadeProgression(owner).catch(() => undefined);
              }
            })
            .finally(refresh);
        } else {
          refresh();
        }
      }
    }, owner);
    const storage = (event: StorageEvent) => {
      if (event.key === null || event.key === arcadeStorageKey(owner)) {
        if (event.newValue === null) {
          void import('../progression/arcade-progression')
            .then((mod) => mod.clearArcadeProgression(owner))
            .finally(refresh);
        } else {
          refresh();
        }
      }
    };
    window.addEventListener('storage', storage);
    return () => {
      stop();
      window.removeEventListener('storage', storage);
    };
  }, [owner, refreshProgression, user]);

  const localData = stored.owner === owner ? stored.result : arcadeData.read(owner);

  const measuredWeakKeys = useMemo(() => {
    const sessions = getLearningSessions({ owner });
    const fromLearn =
      sessions.length > 0
        ? getWeakLetters(5, {
            owner,
            dimensions: {
              language: preferences.language,
              layout: preferences.layout,
              domain: 'prose',
              inputMethod: 'keyboard',
            },
          })
        : [];
    const combined = [...new Set([...fromLearn, ...progression.historicalWeakKeys])];
    return combined.slice(0, 5);
  }, [owner, preferences.language, preferences.layout, progression.historicalWeakKeys]);

  const publicReplays = useMemo(() => {
    const all = [
      ...localData.data.replays.map((value) => value.session),
      ...history.records.map((value) => value.candidate).filter(isCanonicalReplay),
    ];
    const seen = new Set<string>();
    return all
      .filter(
        (value) =>
          value.ownerScope === owner &&
          value.finishedAtWall + EVIDENCE_TTL_MS > Date.now() &&
          value.configuration.privacy === 'public-corpus' &&
          value.events.length > 0 &&
          value.elapsedMs > 0 &&
          !seen.has(value.clientSessionId) &&
          !!seen.add(value.clientSessionId),
      )
      .slice(0, 20);
  }, [history.records, owner, localData]);

  const activeGhostId = active?.ghost?.clientSessionId;
  useEffect(() => {
    if (!activeGhostId || history.loading) return;
    const available = [
      ...localData.data.replays.map((value) => value.session),
      ...history.records.map((value) => value.candidate).filter(isCanonicalReplay),
    ].some(
      (value) =>
        value.clientSessionId === activeGhostId &&
        value.ownerScope === owner &&
        value.finishedAtWall + EVIDENCE_TTL_MS > Date.now() &&
        value.configuration.privacy === 'public-corpus',
    );
    if (!available) {
      setActive(null);
      setError(
        'The selected replay was deleted or expired. The in-progress ghost run was discarded.',
      );
    }
  }, [activeGhostId, history.loading, history.records, localData.data.replays, owner]);

  const medianWpm = useMemo(() => {
    const values = history.records
      .filter(
        (record) =>
          !(
            isCanonicalReplay(record.candidate) &&
            record.candidate.configuration.settings?.arcadeGame
          ),
      )
      .map((record) => record.metricSummary?.wpm ?? record.summary.wpm)
      .filter(
        (value): value is number =>
          typeof value === 'number' && Number.isFinite(value) && value >= 5 && value <= 500,
      )
      .sort((a, b) => a - b);
    return values.length ? values[Math.floor(values.length / 2)] : undefined;
  }, [history.records]);

  const averageAccuracy = useMemo(() => {
    const values = history.records
      .filter(
        (record) =>
          !(
            isCanonicalReplay(record.candidate) &&
            record.candidate.configuration.settings?.arcadeGame
          ),
      )
      .map((record) => record.metricSummary?.inputAccuracy ?? record.summary.accuracy)
      .filter(
        (value): value is number =>
          typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100,
      );
    return values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : undefined;
  }, [history.records]);

  const onlineDaily = Boolean(user) && isBackendConfigured;
  const [serverRankedDate, setServerRankedDate] = useState<string | null>(null);
  const [serverRankedChecked, setServerRankedChecked] = useState(false);
  const dailyRankedUsedToday = dailyRankedUsed({
    online: onlineDaily,
    day,
    serverRankedDate,
    localLastCompletedDate: progression.dailyStreak.lastCompletedUtcDate,
  });

  // Signed-in players open the Daily Gauntlet ready for today's ranked board run.
  const definitionId = definition?.id;
  useEffect(() => {
    if (definitionId !== 'daily-gauntlet' || !onlineDaily) return;
    let cancelled = false;
    setServerRankedChecked(false);
    dailyGauntletApi
      .board()
      .then(({ board }) => {
        if (!cancelled && board.you) setServerRankedDate(board.utcDate);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setServerRankedChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [definitionId, onlineDaily, dailyBoardRefresh]);

  useEffect(() => {
    if (definitionId === 'daily-gauntlet' && onlineDaily && serverRankedChecked && !dailyRankedUsedToday) {
      setRunMode('ranked');
    }
  }, [definitionId, onlineDaily, serverRankedChecked, dailyRankedUsedToday]);

  const begin = useCallback(
    async (withTutorial = false) => {
      if (!definition || starting) return;
      setStarting(true);
      setError('');
      setPreRunCalibrating(false);
      setForceTutorialNext(withTutorial);
      try {
        const effectiveMode: RunMode =
          definition.id === 'daily-gauntlet' && runMode === 'ranked' && dailyRankedUsedToday
            ? 'practice'
            : runMode;
        let daily: { seed: string; text: string } | undefined;
        let onlineDate: string | null = null;
        if (definition.id === 'daily-gauntlet') {
          // Signed-in ranked runs use the server's words so the board can replay them.
          if (effectiveMode === 'ranked' && user && isBackendConfigured) {
            try {
              const today = await dailyGauntletApi.today();
              daily = { seed: `online-daily:${today.utcDate}`, text: today.text };
              onlineDate = today.utcDate;
            } catch {
              daily = undefined;
            }
          }
          daily ??= await dailyChallenge(utcDate());
        }
        setOnlineDailyDate(onlineDate);
        setDailySubmit({ kind: 'idle' });
        const injectWeak =
          effectiveMode !== 'ranked' && definition.id !== 'daily-gauntlet' && trainWeakKeys;

        setActive({
          gameId: definition.id,
          difficulty,
          variant,
          seed: daily?.seed ?? crypto.randomUUID(),
          owner,
          medianWpm,
          averageAccuracy,
          focusMode: focus,
          keyboardLayout: preferences.layout,
          mobile: matchMedia('(max-width: 767px)').matches,
          ghost: publicReplays.find((replay) => replay.clientSessionId === ghostId),
          dailyText: daily?.text,
          runMode: effectiveMode,
          trainWeakKeys: injectWeak,
          weakKeys: injectWeak ? measuredWeakKeys.slice(0, 3) : [],
          slowMode,
          practiceNoFail: effectiveMode === 'practice',
          audioOffsetMs: rhythmOffsetMs,
        });
        setRunNumber((value) => value + 1);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'The game could not be prepared.');
      } finally {
        setStarting(false);
      }
    },
    [
      definition,
      starting,
      runMode,
      dailyRankedUsedToday,
      user,
      trainWeakKeys,
      difficulty,
      variant,
      owner,
      medianWpm,
      averageAccuracy,
      focus,
      preferences.layout,
      publicReplays,
      ghostId,
      measuredWeakKeys,
      slowMode,
      rhythmOffsetMs,
    ],
  );

  // §10: Hub keyboard navigation (Arrows + Enter, 1–8 for Arcade modes, 9 for Signal Run).
  // A layout effect attaches the listener before the cards can be seen, so a key pressed
  // the instant the hub appears is never lost.
  useLayoutEffect(() => {
    if (!isHubView) return;
    const onHubKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }

      if (event.key >= '1' && event.key <= '8') {
        event.preventDefault();
        const idx = Number(event.key) - 1;
        if (GAMES[idx]) navigate(`/arcade/${GAMES[idx].id}`);
        return;
      }
      if (event.key === '9') {
        event.preventDefault();
        navigate('/games');
        return;
      }

      if (
        event.key === 'ArrowRight' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowUp'
      ) {
        event.preventDefault();
        const total = GAMES.length + 1; // the eight arcade games plus the Signal Run tile
        setFocusedCardIdx((prev) => {
          let next = prev;
          if (prev < 0) {
            next = 0;
          } else if (event.key === 'ArrowRight') {
            next = (prev + 1) % total;
          } else if (event.key === 'ArrowLeft') {
            next = (prev - 1 + total) % total;
          } else if (event.key === 'ArrowDown') {
            const step = prev < 2 ? 2 : 3;
            next = Math.min(total - 1, prev + step);
          } else if (event.key === 'ArrowUp') {
            const step = prev <= 4 ? 2 : 3;
            next = Math.max(0, prev - step);
          }
          cardLinksRef.current[next]?.focus();
          return next;
        });
        return;
      }

      if (
        event.key === 'Enter' &&
        focusedCardIdx >= 0 &&
        !(target instanceof HTMLAnchorElement) &&
        !(target instanceof HTMLButtonElement)
      ) {
        event.preventDefault();
        navigate(focusedCardIdx >= GAMES.length ? '/games' : `/arcade/${GAMES[focusedCardIdx].id}`);
      }
    };
    window.addEventListener('keydown', onHubKeyDown);
    return () => window.removeEventListener('keydown', onHubKeyDown);
  }, [isHubView, focusedCardIdx, navigate]);

  // §10: Pre-run Space/Enter start shortcut when focus is not inside select/input/button/link
  useEffect(() => {
    if (!definition || active || starting || preRunCalibrating) return;
    const onPreRunKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.key !== ' ' && event.key !== 'Enter') return;
      const target = event.target;
      if (
        target instanceof HTMLSelectElement ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLButtonElement ||
        target instanceof HTMLAnchorElement ||
        (target instanceof HTMLElement &&
          (target.tagName === 'SUMMARY' || target.isContentEditable))
      ) {
        return;
      }
      event.preventDefault();
      void begin(false);
    };
    window.addEventListener('keydown', onPreRunKey);
    return () => window.removeEventListener('keydown', onPreRunKey);
  }, [definition, active, starting, preRunCalibrating, begin]);

  const submitOnlineDaily = async (evidence: GameEvidence) => {
    if (!onlineDailyDate || !user || evidence.gameId !== 'daily-gauntlet' || evidence.runMode !== 'ranked') return;
    setDailySubmit({ kind: 'sending' });
    try {
      const result = await dailyGauntletApi.submit(user.id, onlineDailyDate, evidence.session);
      setDailyBoard(result.board);
      setServerRankedDate(result.accepted.utcDate);
      setDailySubmit({ kind: 'done', notice: result.notice, score: result.accepted.score });
    } catch (cause) {
      setDailySubmit({
        kind: 'error',
        message:
          cause instanceof Error
            ? `${cause.message} Your run is still saved on this device.`
            : 'The board could not accept this run. It is still saved on this device.',
      });
      setDailyBoardRefresh((value) => value + 1);
    }
  };

  const completed = async (evidence: GameEvidence) => {
    await saveSession(evidence.session, { localOnly: true });
    refreshProgression();
    void submitOnlineDaily(evidence);
    await onCompleted?.(evidence);
  };

  const bestByGame = useMemo(() => {
    const map = new Map<
      GameId,
      {
        score: number;
        accuracy: number | null;
        wpm: number | null;
        finishedAt: number;
        delta: number | null;
      }
    >();
    for (const game of GAMES) {
      const localBests = localData.data.bests.filter((b) => b.gameId === game.id);
      const progBests = Object.values(progression.personalBests).filter(
        (b) => b.gameId === game.id,
      );
      let topScore = -1;
      let topAcc: number | null = null;
      let topWpm: number | null = null;
      let lastAt = 0;

      for (const b of localBests) {
        if (b.score > topScore) {
          topScore = b.score;
          topAcc = b.accuracy;
          topWpm = b.wpm;
        }
        if (b.finishedAt > lastAt) lastAt = b.finishedAt;
      }
      for (const b of progBests) {
        if (b.score > topScore) {
          topScore = b.score;
          topAcc = b.accuracy;
          topWpm = b.wpm;
        }
        if (b.finishedAt > lastAt) lastAt = b.finishedAt;
      }

      const recentRuns = progression.runHistory.filter((r) => r.gameId === game.id);
      const delta =
        recentRuns.length >= 2
          ? recentRuns[recentRuns.length - 1].score - recentRuns[recentRuns.length - 2].score
          : null;

      if (topScore >= 0) {
        map.set(game.id, {
          score: topScore,
          accuracy: topAcc,
          wpm: topWpm,
          finishedAt: lastAt,
          delta,
        });
      }
    }
    return map;
  }, [localData.data.bests, progression.personalBests, progression.runHistory]);

  const selectedSlotBest = useMemo(() => {
    if (!definition) return null;
    const slotKey = `${definition.id}:${difficulty}`;
    const progBest = progression.personalBests[slotKey];
    const localBest = localData.data.bests.find(
      (b) =>
        b.gameId === definition.id && b.difficulty === difficulty && b.variant === variant,
    );
    if (progBest && (!localBest || progBest.score >= localBest.score)) {
      return { score: progBest.score, accuracy: progBest.accuracy };
    }
    if (localBest) {
      return { score: localBest.score, accuracy: localBest.accuracy };
    }
    return null;
  }, [definition, difficulty, variant, progression.personalBests, localData.data.bests]);

  const nowWall = Date.now();

  return (
    <div className={`forge-shell arcade-shell${active ? ' is-in-game' : ''}`}>
      <Header />
      <main id="main-content" className="forge-main arcade-main">
        <div className="arcade-top-chrome">
          {!isHubView && (
          <nav className="arcade-breadcrumb" aria-label="Arcade navigation">
            <Link to="/games">
              Signal Run
              <span className="arcade-kbd-hint" aria-hidden="true">
                [9]
              </span>
            </Link>
            <span aria-hidden="true">/</span>
            <Link to="/arcade">Arcade collection</Link>
            {definition && (
              <>
                <span aria-hidden="true">/</span>
                <span>{definition.name}</span>
              </>
            )}
          </nav>
          )}

          {definition && active?.gameId === definition.id && (
            <div className="arcade-heading arcade-game-heading arcade-inline-heading">
              <div>
                <p className="eyebrow">{GAME_PRESENTATION[definition.id].genre}</p>
                <h1>{definition.name}</h1>
              </div>
              <p>{GAME_PRESENTATION[definition.id].goal}</p>
            </div>
          )}
        </div>

        {isHubView ? (
          <>
            <div className="arcade-hub-head">
              <h1>The Arcade</h1>
              <p>Nine typing games. Every run trains your weakest keys.</p>
            </div>

            {(() => {
              const renderCard = (game: (typeof GAMES)[number], index: number) => {
                const stats = bestByGame.get(game.id);
                const theme = GAME_THEME_TOKENS[game.id];
                const isFlagship = index === 0;
                const played = formatRelativePlayedAt(stats?.finishedAt, nowWall);
                return (
                  <article
                    className="arcade-card"
                    key={game.id}
                    data-card-span={isFlagship ? 'flagship' : 'standard'}
                    data-focused={focusedCardIdx === index ? 'true' : undefined}
                    style={{ '--game-accent': theme.accentHex, '--game-world': theme.worldBgHex } as CSSProperties}
                  >
                    <div className="arcade-card-art">
                      <GamePreview game={game.id} />
                    </div>
                    <div className="arcade-card-copy">
                      {isFlagship && <span className="arcade-card-kicker">Featured</span>}
                      <h2>{game.name}</h2>
                      <p>{game.subtitle}</p>
                      <div className="arcade-card-record">
                        <span>
                          {stats
                            ? `Best ${stats.score.toLocaleString()}${stats.accuracy !== null ? ` · ${formatAccuracyDisplay(stats.accuracy)}` : ''}`
                            : 'New'}
                          {stats?.delta !== null && stats?.delta !== undefined && (
                            <span className="arcade-card-delta">
                              {stats.delta >= 0
                                ? ` +${stats.delta.toLocaleString()}`
                                : ` −${Math.abs(stats.delta).toLocaleString()}`}
                            </span>
                          )}
                          {stats && played !== 'Unplayed' && (
                            <span className="arcade-card-last"> · {played}</span>
                          )}
                        </span>
                        <kbd className="arcade-card-index" aria-hidden="true">
                          {index + 1}
                        </kbd>
                      </div>
                      {isFlagship && (
                        <span className="arcade-card-play" aria-hidden="true">
                          Play
                        </span>
                      )}
                    </div>
                    <Link
                      ref={(el) => {
                        cardLinksRef.current[index] = el;
                      }}
                      className="arcade-card-link"
                      to={`/arcade/${game.id}`}
                      onFocus={() => setFocusedCardIdx(index)}
                    >
                      <span className="sr-only">Open {game.name}</span>
                    </Link>
                  </article>
                );
              };
              return (
                <>
                  <div className="arcade-hub-hero">
                    {renderCard(GAMES[0], 0)}
                    <section className="arcade-daily-callout" aria-label="Daily Gauntlet status">
                      <div className="arcade-daily-callout-top">
                        <span className="arcade-card-kicker">Daily Gauntlet · {day}</span>
                        <h2>Same words for everyone today</h2>
                        <span className="arcade-daily-streak">
                          <strong>Streak {progression.dailyStreak.currentStreak}d</strong>
                          {' · '}
                          {progression.dailyStreak.freezesRemainingThisWeek === 1
                            ? 'Weekly streak freeze ready (1/wk)'
                            : 'Weekly streak freeze active'}
                        </span>
                      </div>
                      <Link className="arcade-daily-run" to="/arcade/daily-gauntlet">
                        Run today’s seed
                      </Link>
                    </section>
                  </div>

                  <Suspense fallback={null}>
                    <ArcadeRankPlate owner={owner} />
                  </Suspense>

                  {weeklySummary.current7Days.runCount > 0 && (
                    <section className="arcade-weekly-strip" aria-label="Weekly personal summary">
                      <div>
                        <span>Runs this week</span>
                        <strong>{weeklySummary.current7Days.runCount}</strong>
                      </div>
                      <div>
                        <span>Accuracy</span>
                        <strong>
                          {formatAccuracyDisplay(weeklySummary.current7Days.meanAccuracy)}
                          {weeklySummary.accuracyDelta !== null && (
                            <small>
                              {weeklySummary.accuracyDelta >= 0
                                ? ` +${weeklySummary.accuracyDelta.toFixed(1)}%`
                                : ` −${Math.abs(weeklySummary.accuracyDelta).toFixed(1)}%`}
                            </small>
                          )}
                        </strong>
                      </div>
                      <div>
                        <span>Median pace</span>
                        <strong>
                          {weeklySummary.current7Days.medianWpm !== null
                            ? `${Math.round(weeklySummary.current7Days.medianWpm)} WPM`
                            : medianWpm
                              ? `${Math.round(medianWpm)} WPM`
                              : '—'}
                        </strong>
                      </div>
                      <div>
                        <span>Keys to work on</span>
                        <strong>
                          {weeklySummary.weakestKeysTrend.length > 0
                            ? weeklySummary.weakestKeysTrend
                                .slice(0, 3)
                                .map((k) => k.key.toUpperCase())
                                .join(' · ')
                            : measuredWeakKeys.length > 0
                              ? measuredWeakKeys
                                  .slice(0, 3)
                                  .map((k) => k.toUpperCase())
                                  .join(' · ')
                              : 'None yet'}
                        </strong>
                      </div>
                    </section>
                  )}

                  <div className="arcade-collection-label">
                    <h2>All games</h2>
                    <span>Arrow keys and Enter, or press a number</span>
                  </div>

                  <div className="arcade-catalog">
                    {GAMES.slice(1).map((game, offset) => renderCard(game, offset + 1))}
                    <article
                      className="arcade-signal-card"
                      data-focused={focusedCardIdx === GAMES.length ? 'true' : undefined}
                      style={{ '--game-accent': '#3FE0D0' } as CSSProperties}
                    >
                      <div className="arcade-card-art">
                        <svg className="arcade-preview" viewBox="0 0 480 240" fill="none" aria-hidden="true" focusable="false">
                          <rect width="480" height="240" fill="#0C1112" />
                          <path d="M0 190L90 160L170 176L260 130L350 146L480 100" stroke="#3FE0D0" strokeOpacity="0.2" strokeWidth="1.5" />
                          <path d="M0 210L100 186L190 200L280 160L380 172L480 140" stroke="#3FE0D0" strokeOpacity="0.12" strokeWidth="1.5" />
                          <path d="M70 168L160 140L250 120L340 92L420 70" stroke="#3FE0D0" strokeDasharray="4 7" strokeWidth="1.5" />
                          <rect x="62" y="160" width="16" height="16" transform="rotate(45 70 168)" fill="#3FE0D0" />
                          <rect x="152" y="132" width="16" height="16" transform="rotate(45 160 140)" fill="#3FE0D0" />
                          <rect x="242" y="112" width="16" height="16" transform="rotate(45 250 120)" fill="#0C1112" stroke="#3FE0D0" strokeWidth="2" />
                          <rect x="332" y="84" width="16" height="16" transform="rotate(45 340 92)" fill="#0C1112" stroke="#3FE0D0" strokeOpacity="0.5" strokeWidth="2" />
                          <rect x="412" y="62" width="16" height="16" transform="rotate(45 420 70)" fill="#0C1112" stroke="#3FE0D0" strokeOpacity="0.3" strokeWidth="2" />
                          <circle cx="250" cy="120" r="30" fill="#3FE0D0" fillOpacity="0.1" />
                        </svg>
                      </div>
                      <div className="arcade-card-copy">
                        <h2>Signal Run</h2>
                        <p>Eighteen words. Three horizons.</p>
                        <div className="arcade-card-record">
                          <span>Calm or timed</span>
                          <kbd className="arcade-card-index" aria-hidden="true">9</kbd>
                        </div>
                      </div>
                      <Link
                        ref={(el) => {
                          cardLinksRef.current[GAMES.length] = el;
                        }}
                        className="arcade-card-link"
                        to="/games"
                        onFocus={() => setFocusedCardIdx(GAMES.length)}
                      >
                        <span className="sr-only">Open Signal Run</span>
                      </Link>
                    </article>
                  </div>
                </>
              );
            })()}
          </>
        ) : !definition ? (
          <section className="panel p-6">
            <h1>This game is not in the collection.</h1>
            <Link className="forge-button" to="/arcade">
              Choose an arcade game
            </Link>
          </section>
        ) : (
          <>
            {active?.gameId !== definition.id && (
              <div className="arcade-heading arcade-game-heading">
                <div>
                  <p className="arcade-genre">{GAME_PRESENTATION[definition.id].genre}</p>
                  <h1>{definition.name}</h1>
                </div>
                <p>{GAME_PRESENTATION[definition.id].goal}</p>
              </div>
            )}

            {active?.gameId === definition.id ? (
              <Suspense fallback={<p role="status">Preparing the local game engine…</p>}>
                <ArcadePlayer
                  key={`${active.seed}:${runNumber}`}
                  options={active}
                  definition={definition}
                  reducedMotion={effectiveReducedMotion}
                  forceTutorial={forceTutorialNext}
                  cosmetics={cosmetics}
                  fallbackWeakKeys={measuredWeakKeys}
                  onExit={() => setActive(null)}
                  onFocusChange={setFocus}
                  onRetry={() => void begin(false)}
                  retrying={starting}
                  onCompleted={completed}
                />
              </Suspense>
            ) : (
              <>
                <section
                  className="arcade-setup"
                  aria-label={`${definition.name} setup`}
                  style={
                    {
                      '--game-accent': GAME_THEME_TOKENS[definition.id].accentHex,
                    } as CSSProperties
                  }
                >
                  <div className="arcade-setup-world">
                    <GamePreview game={definition.id} />
                    <div className="arcade-setup-goal-banner">
                      <span>Run goal</span>
                      <strong>
                        {selectedSlotBest
                          ? `Beat ${selectedSlotBest.score.toLocaleString()}${selectedSlotBest.accuracy !== null ? ` · ${formatAccuracyDisplay(selectedSlotBest.accuracy)}` : ''}`
                          : GAME_PRESENTATION[definition.id].openingTarget}
                      </strong>
                    </div>
                    <details className="arcade-rules">
                      <summary>How to play</summary>
                      <ol>
                        {definition.instructions.map((instruction) => (
                          <li key={instruction}>{instruction}</li>
                        ))}
                      </ol>
                    </details>
                  </div>

                  <div className="arcade-setup-controls">
                    <h2>Your run</h2>
                    <p>The clock starts on your first key. Space or Enter launches.</p>

                    <div className="arcade-setup-select-row">
                      <label>
                        Difficulty
                        <select
                          aria-label="Arcade difficulty"
                          value={difficulty}
                          onChange={(event) => setDifficulty(event.target.value as Difficulty)}
                        >
                          {DIFFICULTIES.map((value) => (
                            <option key={value} value={value}>
                              {value[0].toUpperCase() + value.slice(1)}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label>
                        Mode
                        <select
                          aria-label="Arcade run mode"
                          value={runMode}
                          onChange={(event) => {
                            const nextMode = event.target.value as RunMode;
                            setRunMode(nextMode);
                            if (nextMode === 'ranked') setTrainWeakKeys(false);
                          }}
                        >
                          <option value="casual">Casual</option>
                          <option value="ranked">Ranked</option>
                          <option value="practice">Practice</option>
                        </select>
                      </label>
                    </div>

                    <label>
                      Run length
                      <select
                        aria-label="Arcade run variant"
                        value={variant}
                        onChange={(event) => setVariant(event.target.value as Variant)}
                      >
                        <option value="mission">Mission</option>
                        <option value="endless">Endless · five-minute safety cap</option>
                      </select>
                    </label>

                    <div className="arcade-setup-toggles">
                      <label className="arcade-checkbox">
                        <input
                          type="checkbox"
                          checked={
                            runMode !== 'ranked' &&
                            definition.id !== 'daily-gauntlet' &&
                            trainWeakKeys
                          }
                          disabled={runMode === 'ranked' || definition.id === 'daily-gauntlet'}
                          onChange={(event) => setTrainWeakKeys(event.target.checked)}
                        />
                        <span>
                          Train my weak keys
                          {measuredWeakKeys.length > 0 && runMode !== 'ranked'
                            ? ` (${measuredWeakKeys.slice(0, 3).join(', ')})`
                            : ''}
                        </span>
                      </label>

                      <label className="arcade-checkbox">
                        <input
                          type="checkbox"
                          checked={slowMode}
                          onChange={(event) => setSlowMode(event.target.checked)}
                        />
                        <span>Slow mode (0.75×)</span>
                      </label>

                      <label className="arcade-checkbox">
                        <input
                          type="checkbox"
                          checked={focus}
                          onChange={(event) => setFocus(event.target.checked)}
                        />
                        <span>Quieter Focus Mode</span>
                      </label>
                    </div>

                    {definition.id === 'daily-gauntlet' &&
                      dailyRankedUsedToday &&
                      runMode === 'ranked' && (
                        <small className="arcade-daily-practice-note">
                          Today’s Ranked attempt is already recorded. Launching enters Practice
                          mode.
                        </small>
                      )}

                    {definition.id === 'ghost-gp' && (
                      <label>
                        Your own replay
                        <select
                          aria-label="Your saved ghost run"
                          value={ghostId}
                          onChange={(event) => setGhostId(event.target.value)}
                        >
                          <option value="">Bots only · no personal ghost</option>
                          {publicReplays.map((replay) => (
                            <option
                              key={replay.clientSessionId}
                              value={replay.clientSessionId}
                            >
                              {new Date(replay.finishedAtWall).toLocaleDateString()} ·{' '}
                              {formatWpmDisplay(replay.metrics.wpm, replay.elapsedMs)} WPM ·{' '}
                              {replay.configuration.mode}
                            </option>
                          ))}
                        </select>
                        <small>
                          Only this owner’s public-corpus replays are offered. Private custom text
                          stays excluded.
                        </small>
                      </label>
                    )}

                    {definition.id === 'rhythm-typing' && preRunCalibrating && (
                      <Suspense fallback={<p role="status">Loading audio calibration…</p>}>
                        <LazyRhythmCalibration
                          valueMs={rhythmOffsetMs}
                          reducedMotion={effectiveReducedMotion}
                          onChange={(offset) => setRhythmOffsetMs(offset)}
                          onClose={() => setPreRunCalibrating(false)}
                        />
                      </Suspense>
                    )}

                    <div className="arcade-setup-actions">
                      <button
                        type="button"
                        className="forge-button"
                        onClick={() => void begin(false)}
                        disabled={starting}
                      >
                        {starting ? 'Preparing your game…' : `Play ${definition.name}`}
                        <span aria-hidden="true">→</span>
                      </button>

                      <div className="arcade-setup-secondary-actions">
                        <button
                          type="button"
                          className="forge-button-secondary"
                          onClick={() => void begin(true)}
                          disabled={starting}
                        >
                          20s Tutorial
                        </button>
                        {definition.id === 'rhythm-typing' && !preRunCalibrating && (
                          <button
                            type="button"
                            className="forge-button-secondary"
                            onClick={() => setPreRunCalibrating(true)}
                          >
                            Calibrate offset (
                            {rhythmOffsetMs >= 0 ? `+${rhythmOffsetMs}` : rhythmOffsetMs}ms)
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </section>

                <p className="arcade-contract">
                  {definition.id === 'daily-gauntlet'
                    ? `${day} UTC · identical 3-stage seed for every player. Streak: ${progression.dailyStreak.currentStreak}d (${progression.dailyStreak.freezesRemainingThisWeek}/1 weekly freeze).`
                    : `Adaptive baseline: ${medianWpm ? `${medianWpm.toFixed(0)} WPM from measured history` : '35 WPM until measured history is recorded'}.`}{' '}
                  {definition.id === 'boss-duel' && 'The duel runs 90 seconds in either variant.'}
                </p>

                <section className="arcade-local-board" aria-label="Local arcade leaderboard">
                  <h2>Your personal bests</h2>
                  <p>Saved on this device. Ordered by game score, then typing accuracy.</p>
                  <div className="arcade-table-scroll">
                    <table>
                      <caption>{definition.name} · own device records</caption>
                      <thead>
                        <tr>
                          <th>Difficulty</th>
                          <th>Run</th>
                          <th>Game score</th>
                          <th>Accuracy</th>
                          <th>WPM</th>
                        </tr>
                      </thead>
                      <tbody>
                        {localData.data.bests
                          .filter((best) => best.gameId === definition.id)
                          .map((best) => (
                            <tr key={`${best.difficulty}:${best.variant}`}>
                              <th>{best.difficulty}</th>
                              <td>{best.variant}</td>
                              <td>{best.score.toLocaleString()}</td>
                              <td>
                                {best.accuracy === null
                                  ? '—'
                                  : formatAccuracyDisplay(best.accuracy)}
                              </td>
                              <td>{formatWpmDisplay(best.wpm, best.elapsedMs)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  {!localData.data.bests.some((best) => best.gameId === definition.id) && (
                    <p>No runs yet. Your first game starts the collection.</p>
                  )}
                </section>
              </>
            )}
            {definition.id === 'daily-gauntlet' && (
              <DailyBoardPanel
                signedIn={Boolean(user)}
                refreshKey={dailyBoardRefresh}
                submit={dailySubmit}
                seededBoard={dailyBoard}
              />
            )}
          </>
        )}

        {(localData.error || error) && (
          <p role="status" className="arcade-data-notice">
            {error || localData.error}
          </p>
        )}

        {localData.recoveryText !== null && (
          <div className="arcade-tools">
            <button
              type="button"
              className="forge-button-secondary"
              onClick={() => {
                const url = URL.createObjectURL(
                  new Blob(
                    [JSON.stringify({ ownerId: owner, recovery: localData.recoveryText }, null, 2)],
                    { type: 'application/json' },
                  ),
                );
                const link = document.createElement('a');
                link.href = url;
                link.download = 'sparowtype-arcade-recovery.json';
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}
            >
              Export recovery data
            </button>
            <button
              type="button"
              className="forge-button-secondary"
              onClick={() => {
                try {
                  arcadeData.clear(owner);
                  void import('../progression/arcade-progression').then((mod) =>
                    mod.clearArcadeProgression(owner),
                  );
                } catch (cause) {
                  setError(
                    cause instanceof Error
                      ? cause.message
                      : 'Persistent deletion could not be confirmed.',
                  );
                } finally {
                  setStored({ owner, result: arcadeData.read(owner) });
                  refreshProgression();
                }
              }}
            >
              Clear only this workspace’s arcade data
            </button>
          </div>
        )}

        <p className="arcade-footnote">
          English words · {preferences.layout.toUpperCase()} layout · results saved on this device.
          Every key you press counts toward accuracy, including mistakes you fix.
        </p>
      </main>
      <Footer />
    </div>
  );
}
