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
} from "react";
import { flushSync } from "react-dom";
import { Link, useInRouterContext } from "react-router-dom";
import { usePreferences } from "@/contexts/PreferencesContext";
import { EMPTY_KEYBOARD_INPUT } from "@/lib/live-keyboard";
import { sessionRepository } from "@/services/session-repository";
import { graphemes, utf16ToGraphemeOffset } from "@/lib/typing-core";
import {
  CLEAN_SIGNAL_MILESTONES,
  SIGNAL_RUN_DURATION,
  SIGNAL_RUN_GATES_PER_STAGE,
  SIGNAL_RUN_STAGES,
  canOpenTypingGate,
  computeSignalRunCanonicalMetrics,
  createTypingGame,
  editTypingGame,
  endTypingGame,
  formatAccuracyDisplay,
  isSignalObstacleGate,
  openTypingGate,
  pauseTypingGame,
  resumeTypingGame,
  signalRunFocusKeys,
  signalRunLearnHref,
  startTypingGame,
  tickTypingGame,
  typingGameAccuracy,
  type TypingGameEdit,
  type TypingGameMode,
  type TypingGameState,
} from "@/lib/typing-game";
import {
  readTypingGameRecords,
  mergeTypingGameRecords,
  serializeTypingGameRecords,
  typingGameStorageKey,
  updateTypingGameRecords,
  type TypingGameRecords,
} from "@/lib/typing-game-records";
import {
  ArcadeAudio,
  AUDIO_STORAGE_KEY,
  readAudioSettings,
} from "@/games/engine/audio";
import { GameFeedbackBus } from "@/games/feedback/bus";
import { FlashLimiter } from "@/games/feedback/flash-limiter";
import { LazyInputDebugOverlay, useTypingInput } from "@/games/input";
import { buildThemeCssVariables } from "@/games/theme/tokens";
import { SignalScene } from "./SignalScene";
import "./games.css";

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

const readRecords = (owner: string) => {
  try {
    return {
      available: true,
      records: readTypingGameRecords(
        localStorage.getItem(typingGameStorageKey(owner)),
      ),
    };
  } catch {
    return { available: false, records: {} as TypingGameRecords };
  }
};

const accuracyLabel = (state: TypingGameState) => {
  const accuracy = typingGameAccuracy(state);
  if (accuracy === null) return "—";
  const formatted = formatAccuracyDisplay(accuracy, {
    allCorrect: state.attempts > 0 && state.correctAttempts === state.attempts,
  });
  return formatted === "100%" ? "100.0%" : formatted;
};

const SIGNAL_THEME_STYLE = buildThemeCssVariables(
  "signal-run",
) as CSSProperties;

const LazyLiveKeyboard = lazy(() =>
  import("@/components/typing/LiveKeyboard").then((m) => ({
    default: m.LiveKeyboard,
  })),
);

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function SignalRun({ owner }: { owner: string }) {
  const { preferences } = usePreferences();
  const inRouter = useInRouterContext();
  const [osReducedMotion, setOsReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function")
      return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setOsReducedMotion(media.matches);
    sync();
    media.addEventListener?.("change", sync);
    return () => media.removeEventListener?.("change", sync);
  }, []);

  const effectiveReducedMotion = preferences.reducedMotion || osReducedMotion;
  const [learnerKeyboard, setLearnerKeyboard] = useState(false);
  const [lastPressedCode, setLastPressedCode] = useState<string | null>(null);
  const isMobileViewport =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : false;

  const [audioSettings, setAudioSettings] = useState(() => {
    try {
      return readAudioSettings(localStorage);
    } catch {
      return readAudioSettings();
    }
  });
  const audioRef = useRef<ArcadeAudio | null>(null);
  const [flashLimiter] = useState(() => new FlashLimiter());
  const [feedbackBus] = useState(
    () =>
      new GameFeedbackBus({
        reducedMotion: effectiveReducedMotion,
        flashLimiter,
        seed: "signal-run-feedback",
      }),
  );

  useEffect(() => {
    const synth = new ArcadeAudio(audioSettings);
    audioRef.current = synth;
    feedbackBus.setAudio(synth);
    return () => {
      feedbackBus.setAudio(null);
      synth.dispose();
      audioRef.current = null;
    };
    // Keep single AudioContext lifecycle across setting updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedbackBus]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.settings = audioSettings;
    }
  }, [audioSettings]);

  useEffect(() => {
    feedbackBus.reducedMotion = effectiveReducedMotion;
  }, [effectiveReducedMotion, feedbackBus]);

  const [dockNudgeKey, setDockNudgeKey] = useState(0);
  const [scenePulse, setScenePulse] = useState(false);

  useEffect(() => {
    if (!scenePulse) return;
    const timer = window.setTimeout(() => setScenePulse(false), 180);
    return () => window.clearTimeout(timer);
  }, [scenePulse]);

  const [game, setGame] = useState(() => createTypingGame("calm", newSeed()));
  const current = useRef(game);
  const [draft, setDraft] = useState("");
  const [composing, setComposing] = useState(false);
  const composingRef = useRef(false);
  const [notice, setNotice] = useState("");
  const [initialRecords] = useState(() => readRecords(owner));
  const [records, setRecords] = useState<TypingGameRecords>(
    initialRecords.records,
  );
  const recordsRef = useRef(records);
  const [storageNotice, setStorageNotice] = useState(
    initialRecords.available
      ? ""
      : "Browser storage is unavailable. Bests stay in memory for this visit.",
  );
  const replaceRecords = useCallback((next: TypingGameRecords) => {
    recordsRef.current = next;
    setRecords(next);
  }, []);
  const input = useRef<HTMLInputElement>(null),
    resume = useRef<HTMLButtonElement>(null);
  const nativeEdit = useRef<(TypingGameEdit & { gate: number }) | null>(null);
  const compositionStart = useRef<{
    start: number;
    end: number;
    gate: number;
  } | null>(null);
  const saved = useRef<TypingGameState | null>(null);

  const send = useCallback(
    (change: (state: TypingGameState) => TypingGameState) => {
      const next = change(current.current);
      current.current = next;
      setGame(next);
      return next;
    },
    [],
  );

  const resetDraft = useCallback(() => {
    nativeEdit.current = null;
    compositionStart.current = null;
    composingRef.current = false;
    setComposing(false);
    setDraft("");
    setNotice("");
  }, []);

  const pause = useCallback(
    (message = "Paused. Your committed word and accuracy are kept.") => {
      const next = send((state) => pauseTypingGame(state, performance.now()));
      if (next.phase === "paused") {
        composingRef.current = false;
        setComposing(false);
        setDraft(next.draft);
        nativeEdit.current = null;
        compositionStart.current = null;
        setNotice(message);
      }
    },
    [send],
  );

  const openRef = useRef<() => void>(() => undefined);
  const { controller: signalController, layoutLabel: signalLayoutLabel } =
    useTypingInput(input, {
      modeId: "signal-run",
      initialLayout: preferences.layout,
      wordBufferHost: true,
      isPaused: () => current.current.phase === "paused",
      isPlayable: () => current.current.phase === "playing",
      isBlurInsidePlayer: () => true,
      onIntent: (intent) => {
        if (intent.kind === "commit") openRef.current();
        if (intent.kind === "special" && intent.action === "pause") pause();
      },
    });

  useEffect(() => {
    if (game.phase !== "playing" || game.mode !== "paced") return;
    const timer = setInterval(
      () => send((state) => tickTypingGame(state, performance.now())),
      100,
    );
    return () => clearInterval(timer);
  }, [game.phase, game.mode, send]);

  useEffect(() => {
    const hidden = () => {
      if (document.hidden)
        pause("Paused while this tab was away. Resume whenever you are ready.");
    };
    const blurred = () =>
      pause(
        "Paused while this window was away. Resume whenever you are ready.",
      );
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("blur", blurred);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("blur", blurred);
    };
  }, [pause]);

  useIsomorphicLayoutEffect(() => {
    if (game.phase === "paused" && !document.hidden)
      resume.current?.focus({ preventScroll: true });
  }, [game.phase]);

  useEffect(() => {
    const field = input.current;
    if (!field) return;
    const capture = (event: InputEvent) => {
      nativeEdit.current = null;
      if (
        event.isComposing ||
        composingRef.current ||
        typeof event.data !== "string"
      )
        return;
      nativeEdit.current = {
        start: utf16ToGraphemeOffset(
          field.value,
          field.selectionStart ?? field.value.length,
        ),
        end: utf16ToGraphemeOffset(
          field.value,
          field.selectionEnd ?? field.value.length,
        ),
        text: event.data,
        gate: current.current.gate,
      };
    };
    field.addEventListener("beforeinput", capture);
    return () => field.removeEventListener("beforeinput", capture);
  }, [game.phase]);

  useEffect(() => {
    if (game.phase !== "complete" || saved.current === game) return;
    saved.current = game;
    const stored = readRecords(owner);
    const baseline = mergeTypingGameRecords(recordsRef.current, stored.records);
    const next = updateTypingGameRecords(baseline, game);
    const earnedNewBest =
      serializeTypingGameRecords(next) !== serializeTypingGameRecords(baseline);
    replaceRecords(next);
    if (earnedNewBest) {
      feedbackBus.emit({
        kind: "personal-best",
        t: performance.now(),
        newBest: game.gate,
        isResultsScreen: true,
      });
    }
    if (!stored.available) {
      setStorageNotice(
        "Browser storage could not be read. This visit’s best stays in memory; stored bests were not overwritten.",
      );
      return;
    }
    try {
      if (
        serializeTypingGameRecords(next) !==
        serializeTypingGameRecords(stored.records)
      ) {
        localStorage.setItem(
          typingGameStorageKey(owner),
          serializeTypingGameRecords(next),
        );
      }
      setStorageNotice("");
    } catch {
      setStorageNotice(
        "Browser storage is unavailable. This visit’s best is kept in memory.",
      );
    }
  }, [feedbackBus, game, owner, replaceRecords]);

  useEffect(() => {
    const synchronize = (event: StorageEvent) => {
      if (event.key !== null && event.key !== typingGameStorageKey(owner))
        return;
      if (event.key === null || event.newValue === null) {
        replaceRecords({});
        setStorageNotice("Game bests were cleared in another tab.");
        return;
      }
      const stored = readRecords(owner);
      if (!stored.available) {
        setStorageNotice(
          "Browser storage could not be read. Bests stay in memory for this visit.",
        );
        return;
      }
      const merged = mergeTypingGameRecords(recordsRef.current, stored.records);
      replaceRecords(merged);
      if (
        serializeTypingGameRecords(merged) !==
        serializeTypingGameRecords(stored.records)
      ) {
        try {
          localStorage.setItem(
            typingGameStorageKey(owner),
            serializeTypingGameRecords(merged),
          );
        } catch {
          setStorageNotice(
            "Browser storage could not be updated. This visit’s best stays in memory.",
          );
        }
      }
    };
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, [owner, replaceRecords]);

  useEffect(
    () =>
      sessionRepository.subscribe((event) => {
        if (event.type !== "clear" || event.ownerId !== owner) return;
        replaceRecords({});
        send((state) => createTypingGame(state.mode, newSeed()));
        resetDraft();
        setStorageNotice("Local game data cleared.");
      }),
    [owner, replaceRecords, resetDraft, send],
  );

  const toggleSound = async () => {
    const next = { ...audioSettings, muted: !audioSettings.muted };
    setAudioSettings(next);
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* Ephemeral audio preference in restricted storage. */
    }
    if (audioRef.current) {
      audioRef.current.settings = next;
      if (!next.muted) {
        await audioRef.current.unlock();
        audioRef.current.playLockClick();
      }
    }
  };

  const chooseMode = (mode: TypingGameMode) => {
    send(() => createTypingGame(mode, newSeed()));
    resetDraft();
  };

  const launch = () => {
    void audioRef.current?.unlock();
    flushSync(() => {
      send((state) => startTypingGame(state, performance.now()));
    });
    input.current?.focus({ preventScroll: true });
  };

  const resumeRun = () => {
    void audioRef.current?.unlock();
    flushSync(() => {
      send((state) => resumeTypingGame(state, performance.now()));
    });
    setNotice("");
    input.current?.focus({ preventScroll: true });
    input.current?.setSelectionRange(
      current.current.draft.length,
      current.current.draft.length,
    );
  };

  const open = () => {
    if (composingRef.current) return;
    const now = performance.now();
    setLastPressedCode(null);
    flushSync(() => {
      const before = current.current;
      const next = send((state) => openTypingGate(state, now));
      if (next.gate > before.gate) {
        resetDraft();
        const flashDecision = flashLimiter.requestFlash({
          timestampMs: now,
          areaFraction: 0.14,
          opacity: 0.16,
          luminanceDelta: 0.12,
          isRed: false,
          colorHex: "#4AF2EA",
        });
        if (flashDecision.approved && !effectiveReducedMotion) {
          setScenePulse(true);
        }

        const isMilestone = (
          CLEAN_SIGNAL_MILESTONES as readonly number[]
        ).includes(next.cleanStreak);
        if (next.gate % SIGNAL_RUN_GATES_PER_STAGE === 0) {
          feedbackBus.emit({
            kind: "wave-clear",
            t: now,
            wave: Math.floor(next.gate / SIGNAL_RUN_GATES_PER_STAGE),
          });
        } else {
          feedbackBus.emit({ kind: "lock-on", t: now, targetId: next.gate });
          audioRef.current?.tone(523.25, 0.055);
        }
        if (isMilestone) {
          feedbackBus.emit({
            kind: "combo-milestone",
            t: now,
            combo:
              next.cleanStreak >= 12 ? 50 : next.cleanStreak >= 6 ? 25 : 10,
          });
        }

        const nextIsObstacle =
          next.phase === "playing" &&
          isSignalObstacleGate(next.gate, next.obstacleGates);
        setNotice(
          next.phase === "complete"
            ? "Signal restored. All 18 gates are open."
            : `${next.gate} of 18 gates open.${next.gate % 6 === 0 ? " New stage reached." : ""}${nextIsObstacle ? ` Obstacle relay ahead (tier ${next.speedTier + 1}).` : " Next word ready."}`,
        );
      } else if (next.phase === "playing") {
        setNotice(
          "Match the whole word to open this gate. You can correct any character.",
        );
      }
    });
    if (current.current.phase === "playing") {
      input.current?.focus({ preventScroll: true });
      input.current?.setSelectionRange(
        current.current.draft.length,
        current.current.draft.length,
      );
    }
  };
  openRef.current = open;

  const commit = (
    text: string,
    assisted = false,
    explicit?: TypingGameEdit,
  ) => {
    const now = performance.now();
    const before = current.current;
    const next = send((state) =>
      editTypingGame(state, text, now, assisted, explicit),
    );
    setDraft(next.draft);
    nativeEdit.current = null;

    if (next.gateMistakes > before.gateMistakes) {
      feedbackBus.emit({ kind: "wrong-key", t: now });
      if (!effectiveReducedMotion) {
        setDockNudgeKey((prev) => prev + 1);
      }
    } else if (next.correctAttempts > before.correctAttempts) {
      feedbackBus.emit({
        kind: "correct-key",
        t: now,
        streak: next.cleanStreak,
      });
    }
  };

  const active = game.phase === "playing" || game.phase === "paused";
  const stage = Math.min(
    SIGNAL_RUN_STAGES.length - 1,
    Math.floor(game.gate / SIGNAL_RUN_GATES_PER_STAGE),
  );
  const word = game.deck[game.gate] ?? "";
  const units = graphemes(word),
    typed = graphemes(game.draft);
  const hasWrong = typed.some((unit, index) => units[index] !== unit);
  const best = records[game.mode];
  const ready = canOpenTypingGate(game);
  const finished = game.phase === "complete";
  const remaining = Math.max(
    0,
    Math.ceil((SIGNAL_RUN_DURATION - game.elapsedMs) / 1000),
  );
  const currentObstacle =
    !finished && isSignalObstacleGate(game.gate, game.obstacleGates);

  const canonical = useMemo(
    () => (finished ? computeSignalRunCanonicalMetrics(game) : null),
    [finished, game],
  );
  const focusKeys = useMemo(
    () => (finished ? signalRunFocusKeys(game) : []),
    [finished, game],
  );
  const learnHref = useMemo(
    () =>
      finished
        ? signalRunLearnHref(game, {
            language: preferences.language || "en",
            layout: preferences.layout || "qwerty",
          })
        : null,
    [finished, game, preferences.language, preferences.layout],
  );

  return (
    <div
      className="signal-game grid gap-5 lg:grid-cols-[minmax(0,1fr)_18.5rem]"
      data-reduced-motion={effectiveReducedMotion}
      style={SIGNAL_THEME_STYLE}
    >
      <section
        className="signal-instrument-panel min-w-0 overflow-hidden"
        aria-label="Signal Run game"
        data-testid="signal-run"
        data-phase={game.phase}
        data-mode={game.mode}
      >
        <div className="signal-topbar">
          <div className="signal-topbar-title">
            <span className="signal-status-pip" data-phase={game.phase} />
            <span>SIGNAL RUN</span>
            <span className="signal-topbar-tag">
              STAGE 0{stage + 1} ·{" "}
              {game.cleanStreak > 0
                ? `CLEAN SIGNAL ×${game.cleanStreak}`
                : "CARRIER STANDBY"}
            </span>
          </div>
          <div className="signal-topbar-controls">
            <span className="signal-topbar-meta">LOCAL PLAY · UNRANKED</span>
            <button
              type="button"
              className="signal-keyboard-toggle"
              aria-label={
                learnerKeyboard
                  ? "Keys on — hide learner keyboard"
                  : "Keys off — show learner keyboard"
              }
              aria-pressed={learnerKeyboard}
              onClick={() => setLearnerKeyboard((prev) => !prev)}
            >
              {learnerKeyboard ? "KEYS ON" : "KEYS OFF"}
            </button>
            <button
              type="button"
              className="signal-audio-toggle"
              aria-label={
                audioSettings.muted
                  ? "Sound off — enable signal audio"
                  : "Sound on — mute signal audio"
              }
              aria-pressed={!audioSettings.muted}
              onClick={() => void toggleSound()}
            >
              {audioSettings.muted ? "SOUND OFF" : "SOUND ON"}
            </button>
          </div>
        </div>

        <div className="signal-play-body">
          <SignalScene
            gate={game.gate}
            totalGates={game.deck.length}
            cleanStreak={game.cleanStreak}
            speedTier={game.speedTier}
            obstacleGates={game.obstacleGates}
            reducedMotion={effectiveReducedMotion}
            ready={ready}
            hasError={hasWrong}
            pulseActive={scenePulse}
          />

          <div
            className="signal-stage-list grid grid-cols-3 gap-3"
            role="group"
            aria-label="Journey stages"
          >
            {SIGNAL_RUN_STAGES.map((item, index) => (
              <div
                key={item.name}
                className="signal-stage pt-2.5"
                data-current={stage === index}
                data-complete={game.gate >= (index + 1) * 6}
              >
                <p className="signal-stage-index">STAGE 0{index + 1}</p>
                <p className="signal-stage-name">{item.name}</p>
                <p className="signal-stage-count">
                  {Math.max(0, Math.min(6, game.gate - index * 6))} / 6 gates
                </p>
              </div>
            ))}
          </div>

          <div className="signal-metrics">
            <div className="signal-metric-cell">
              <p className="signal-metric-label">Gates open</p>
              <p className="signal-metric-value" data-testid="game-gates">
                {game.gate}
                <span className="signal-metric-unit"> / 18</span>
              </p>
            </div>
            <div className="signal-metric-cell">
              <p className="signal-metric-label">Input accuracy</p>
              <p className="signal-metric-value" data-testid="game-accuracy">
                {accuracyLabel(game)}
              </p>
            </div>
            <div className="signal-metric-cell">
              <p className="signal-metric-label">
                {game.mode === "paced" ? "Time left" : "Your pace"}
              </p>
              <p className="signal-metric-value">
                {game.mode === "paced" ? `${remaining}s` : "No timer"}
              </p>
            </div>
            <div className="signal-metric-cell">
              <p className="signal-metric-label">Clean signal</p>
              <p className="signal-metric-value" data-testid="game-clean-signal">
                ×{game.cleanStreak}
                <span className="signal-metric-unit">
                  {" "}
                  +{game.cleanSignalBonus}
                </span>
              </p>
            </div>
          </div>

          {finished ? (
            <div className="signal-result space-y-4 py-2" data-testid="game-result">
              <p className="signal-eyebrow">
                {game.outcome === "cleared"
                  ? "NETWORK RESTORED"
                  : game.outcome === "timeout"
                    ? "ACTIVE WINDOW COMPLETE"
                    : "RUN SAVED FOR THIS VISIT"}
              </p>
              <h2 className="signal-result-heading">
                {game.outcome === "cleared"
                  ? "Every gate. One clear signal."
                  : `${game.gate} gates opened across the relay.`}
              </h2>
              <p className="signal-result-copy">
                {game.cleanGates} clean gates · best clean chain{" "}
                {game.bestCleanChain} · peak streak ×{game.peakCleanStreak} ·
                Clean Signal bonus +{game.cleanSignalBonus} pts. Bonus points
                reward error-free gate chains without altering measured
                accuracy.
              </p>
              <p
                className="signal-evidence-line"
                data-testid="game-attempt-evidence"
              >
                {game.correctAttempts} / {game.attempts} correct character
                attempts · {game.deletedCharacters} deleted
              </p>
              <p className="signal-result-meta">
                Active time {(game.elapsedMs / 1000).toFixed(1)}s
                {game.paused ? " · pauses excluded" : ""}
                {game.assisted
                  ? " · assisted input; excluded from local bests"
                  : ""}
                . Game summaries stay in this browser and do not enter typing
                history or leaderboards.
              </p>

              {learnHref && focusKeys.length > 0 && (
                <div className="signal-learn-callout">
                  <span>
                    Targeted key drill available for{" "}
                    <kbd>{focusKeys.join(", ")}</kbd>
                  </span>
                  {inRouter ? (
                    <Link
                      to={learnHref}
                      className="signal-learn-link"
                      data-testid="signal-learn-link"
                    >
                      Practice missed keys ({focusKeys.join(", ")}) in Learn →
                    </Link>
                  ) : (
                    <a
                      href={learnHref}
                      className="signal-learn-link"
                      data-testid="signal-learn-link"
                    >
                      Practice missed keys ({focusKeys.join(", ")}) in Learn →
                    </a>
                  )}
                </div>
              )}

              {canonical && (
                <details
                  className="signal-canonical-details"
                  data-testid="signal-how-measured"
                >
                  <summary>How was this measured?</summary>
                  <div className="signal-canonical-body">
                    <p>
                      Error rates follow Soukoreff &amp; MacKenzie (CHI 2003) so{" "}
                      <code>TER = CER + UER</code>. Headline keystroke accuracy (
                      <code>
                        {formatAccuracyDisplay(canonical.keystrokeAccuracy, {
                          allCorrect:
                            game.attempts > 0 &&
                            game.correctAttempts === game.attempts,
                        })}
                      </code>
                      ) counts original insertion attempts and never rounds
                      values below 100 up to 100%.
                    </p>
                    <dl className="signal-canonical-grid">
                      <div>
                        <dt>TER</dt>
                        <dd>
                          {canonical.TER.toFixed(2)}% (INF {canonical.INF} + IF{" "}
                          {canonical.IF})
                        </dd>
                      </div>
                      <div>
                        <dt>CER</dt>
                        <dd>
                          {canonical.CER.toFixed(2)}% ({canonical.IF} fixed)
                        </dd>
                      </div>
                      <div>
                        <dt>UER</dt>
                        <dd>
                          {canonical.UER.toFixed(2)}% ({canonical.INF} left)
                        </dd>
                      </div>
                      <div>
                        <dt>KSPC</dt>
                        <dd>
                          {canonical.KSPC !== null
                            ? canonical.KSPC.toFixed(2)
                            : "—"}{" "}
                          (F={canonical.F})
                        </dd>
                      </div>
                    </dl>
                  </div>
                </details>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  className="signal-btn-primary"
                  onClick={() => chooseMode(game.mode)}
                >
                  Play again
                </button>
              </div>
            </div>
          ) : (
            <>
              <div
                className="signal-mode-switch flex flex-wrap gap-2"
                role="group"
                aria-label="Game mode"
              >
                <button
                  type="button"
                  className={
                    game.mode === "calm"
                      ? "signal-btn-primary"
                      : "signal-btn-secondary"
                  }
                  aria-pressed={game.mode === "calm"}
                  disabled={active}
                  onClick={() => chooseMode("calm")}
                >
                  Calm journey
                </button>
                <button
                  type="button"
                  className={
                    game.mode === "paced"
                      ? "signal-btn-primary"
                      : "signal-btn-secondary"
                  }
                  aria-pressed={game.mode === "paced"}
                  disabled={active}
                  onClick={() => chooseMode("paced")}
                >
                  60-second run
                </button>
              </div>

              <div key={game.gate} className="signal-gate-entry">
                <div className="signal-gate-header">
                  <span>
                    {game.phase === "ready"
                      ? "GATE 01 STANDBY"
                      : `GATE ${String(game.gate + 1).padStart(2, "0")}`}{" "}
                    · {SIGNAL_RUN_STAGES[stage].label}
                  </span>
                  {currentObstacle && (
                    <span className="signal-obstacle-badge">
                      ▲ OBSTACLE TIER {game.speedTier + 1}
                    </span>
                  )}
                </div>

                <div className="signal-target-plate-wrap">
                  <div
                    role="group"
                    className="signal-target"
                    data-testid="game-target"
                    data-ready={ready ? "true" : undefined}
                    data-error={hasWrong ? "true" : undefined}
                    data-long={units.length >= 10 ? "true" : undefined}
                    aria-label={`Target word: ${word}`}
                  >
                    {units.map((unit, index) => (
                      <span
                        key={index}
                        className="signal-target-character"
                        data-state={
                          typed[index] === undefined
                            ? "untyped"
                            : typed[index] === unit
                              ? "correct"
                              : "incorrect"
                        }
                        data-current={typed.length === index}
                      >
                        {unit}
                      </span>
                    ))}
                    {typed.length > units.length && (
                      <span className="signal-target-extra" aria-hidden="true">
                        {typed.slice(units.length).join("")}
                      </span>
                    )}
                  </div>
                </div>

                <p className="signal-target-hint">
                  {ready ? (
                    <span className="signal-hint-ready">
                      <span aria-hidden="true">✓</span> Word matched. Press
                      Enter or Open gate.
                    </span>
                  ) : hasWrong ? (
                    <span className="signal-hint-error">
                      <span aria-hidden="true">×</span> Character mismatch.
                      Backspace to edit; original attempts stay counted.
                    </span>
                  ) : (
                    "Type the word shown in the reticle, then press Enter to open the gate."
                  )}
                </p>
              </div>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  open();
                }}
                className="signal-input-form"
                data-nudge={
                  dockNudgeKey > 0 && !effectiveReducedMotion
                    ? dockNudgeKey % 2 === 0
                      ? "even"
                      : "odd"
                    : undefined
                }
              >
                <label htmlFor="signal-word" className="signal-input-label">
                  Your word
                </label>
                <input
                  id="signal-word"
                  ref={input}
                  className="signal-word-input"
                  aria-describedby="signal-input-help"
                  aria-invalid={hasWrong || undefined}
                  data-ready={ready ? "true" : undefined}
                  placeholder={
                    game.phase === "playing"
                      ? "Type the gate word…"
                      : game.phase === "paused"
                        ? "Resume to continue typing…"
                        : "Start run to arm input…"
                  }
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  enterKeyHint="go"
                  maxLength={64}
                  disabled={game.phase !== "playing"}
                  value={draft}
                  onChange={() => undefined}
                  onInput={(event) => {
                    const native = event.nativeEvent as InputEvent;
                    if (
                      ["insertFromPaste", "insertFromDrop"].includes(
                        native.inputType,
                      )
                    ) {
                      event.currentTarget.value = current.current.draft;
                      setDraft(current.current.draft);
                      setNotice(
                        "Type each word yourself. Paste and drop are disabled in this game.",
                      );
                      return;
                    }
                    if (composingRef.current || native.isComposing) {
                      setDraft(event.currentTarget.value);
                      return;
                    }
                    if (notice.startsWith("Type each word yourself.")) {
                      setNotice("");
                    }
                    const edit =
                      nativeEdit.current?.gate === current.current.gate
                        ? nativeEdit.current
                        : undefined;
                    commit(
                      event.currentTarget.value,
                      native.inputType === "insertReplacementText",
                      edit,
                    );
                  }}
                  onCompositionStart={(event) => {
                    composingRef.current = true;
                    setComposing(true);
                    nativeEdit.current = null;
                    const field = event.currentTarget;
                    compositionStart.current = {
                      start: utf16ToGraphemeOffset(
                        field.value,
                        field.selectionStart ?? 0,
                      ),
                      end: utf16ToGraphemeOffset(
                        field.value,
                        field.selectionEnd ?? 0,
                      ),
                      gate: current.current.gate,
                    };
                  }}
                  onCompositionEnd={(event) => {
                    composingRef.current = false;
                    setComposing(false);
                    const range = compositionStart.current;
                    compositionStart.current = null;
                    commit(
                      event.currentTarget.value,
                      false,
                      range?.gate === current.current.gate && event.data
                        ? {
                            start: range.start,
                            end: range.end,
                            text: event.data,
                          }
                        : undefined,
                    );
                  }}
                  onKeyDown={(event) => {
                    void audioRef.current?.unlock();
                    if (event.code) setLastPressedCode(event.code);
                    if (
                      composingRef.current ||
                      event.nativeEvent.isComposing ||
                      event.keyCode === 229
                    )
                      return;
                    if (event.key === "Escape") {
                      event.preventDefault();
                      pause();
                    }
                    if (event.getModifierState("CapsLock")) {
                      setNotice(
                        "Caps Lock is on. Target words are lowercase.",
                      );
                    } else if (notice.startsWith("Caps Lock")) {
                      setNotice("");
                    }
                  }}
                  onKeyUp={(event) => {
                    if (event.code) {
                      setLastPressedCode((prev) =>
                        prev === event.code ? null : prev,
                      );
                    }
                    if (
                      !event.getModifierState("CapsLock") &&
                      notice.startsWith("Caps Lock")
                    ) {
                      setNotice("");
                    }
                  }}
                  onPaste={(event) => {
                    event.preventDefault();
                    setNotice(
                      "Type each word yourself. Paste and drop are disabled in this game.",
                    );
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setNotice(
                      "Type each word yourself. Paste and drop are disabled in this game.",
                    );
                  }}
                />
                <p id="signal-input-help" className="signal-input-help">
                  First character starts the clock · Backspace edits buffer ·
                  Enter commits · Esc pauses
                </p>
                <div className="signal-input-actions">
                  {game.phase === "ready" ? (
                    <button
                      type="button"
                      className="signal-btn-primary flex-1"
                      onClick={launch}
                    >
                      Start{" "}
                      {game.mode === "calm" ? "calm journey" : "60-second run"}
                    </button>
                  ) : game.phase === "paused" ? (
                    <button
                      ref={resume}
                      type="button"
                      className="signal-btn-primary flex-1"
                      onClick={resumeRun}
                    >
                      Resume game
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="signal-btn-primary flex-1"
                      disabled={!ready || composing}
                    >
                      Open gate
                    </button>
                  )}
                  {game.phase === "playing" && (
                    <button
                      type="button"
                      className="signal-btn-secondary"
                      disabled={composing}
                      onClick={() => pause()}
                    >
                      Pause
                    </button>
                  )}
                  {active && (
                    <button
                      type="button"
                      className="signal-btn-secondary"
                      disabled={composing}
                      onClick={() => {
                        send((state) =>
                          endTypingGame(state, performance.now()),
                        );
                      }}
                    >
                      End run
                    </button>
                  )}
                  {active && (
                    <button
                      type="button"
                      className="signal-btn-icon"
                      aria-label="Restart game"
                      disabled={composing}
                      onClick={() => chooseMode(game.mode)}
                    >
                      <span aria-hidden="true">↺</span>
                    </button>
                  )}
                </div>
              </form>

              {learnerKeyboard && (
                <div className="signal-learner-keyboard" data-testid="signal-learner-keyboard">
                  <Suspense fallback={null}>
                    <LazyLiveKeyboard
                      layout={preferences.layout || "qwerty"}
                      language={preferences.language || "en"}
                      input={EMPTY_KEYBOARD_INPUT}
                      pressedCode={lastPressedCode}
                      expectedCharacter={
                        ready ? "\n" : hasWrong ? null : (units[typed.length] ?? null)
                      }
                      enlargeExpectedHitbox={isMobileViewport}
                      visible={learnerKeyboard}
                      fingerGuide={true}
                      reducedMotion={effectiveReducedMotion}
                      onVisibilityChange={setLearnerKeyboard}
                      onVirtualKey={(char, code) => {
                        void audioRef.current?.unlock();
                        if (current.current.phase !== "playing") return;
                        setLastPressedCode(code || null);
                        if (code) {
                          window.setTimeout(() => {
                            setLastPressedCode((prev) =>
                              prev === code ? null : prev,
                            );
                          }, 120);
                        }
                        if (code === "Backspace" || char === "Backspace") {
                          const prevUnits = graphemes(current.current.draft);
                          if (prevUnits.length === 0) return;
                          commit(prevUnits.slice(0, -1).join(""));
                          return;
                        }
                        if (code === "Enter" || char === "\n") {
                          open();
                          return;
                        }
                        if (code === "Tab" || char === "\t") return;
                        commit(current.current.draft + char);
                      }}
                    />
                  </Suspense>
                </div>
              )}
            </>
          )}

          <p
            role="status"
            aria-live="polite"
            className="signal-live-status"
          >
            {notice}
          </p>
          <LazyInputDebugOverlay
            controller={signalController}
            layoutLabel={signalLayoutLabel}
          />
        </div>
      </section>

      <aside className="signal-aside space-y-4">
        <section className="signal-instrument-panel p-4 sm:p-5">
          <p className="signal-eyebrow">RELAY PROTOCOL</p>
          <h2 className="signal-aside-heading mt-2">Reconnect the horizon.</h2>
          <p className="signal-aside-copy mt-2">
            Route a carrier signal across three sectors by opening 18 English
            word gates. Obstacle relays scale word length as your gate pace
            climbs.
          </p>
          <ol className="signal-protocol-list mt-4 space-y-2.5">
            <li>
              <span className="signal-step-num">01</span> Match the active gate
              word in the buffer.
            </li>
            <li>
              <span className="signal-step-num">02</span> Press Enter or Open
              gate to commit.
            </li>
            <li>
              <span className="signal-step-num">03</span> Chain clean gates for
              Clean Signal streak bonus.
            </li>
          </ol>
          <p className="signal-aside-meta mt-4">
            Calm has no deadline. Paced runs for 60 active seconds. Leaving this
            tab pauses automatically.
          </p>
        </section>

        <section
          className="signal-instrument-panel p-4 sm:p-5"
          aria-label="Local game best"
        >
          <p className="signal-eyebrow">THIS BROWSER · UNVERIFIED</p>
          <h2 className="signal-aside-heading mt-2">
            Your {game.mode === "calm" ? "calm" : "paced"} best
          </h2>
          {best ? (
            <>
              <p className="signal-best-gates mt-3">
                {best.gates}
                <span className="signal-best-unit"> / 18 gates</span>
              </p>
              <p className="signal-aside-copy mt-1.5">
                {best.cleanGates} clean · {best.accuracy.toFixed(1)}% accuracy
              </p>
              <p className="signal-aside-meta mt-1.5">
                {(best.elapsedMs / 1000).toFixed(1)}s active
                {best.paused ? " · pauses used" : ""}
              </p>
            </>
          ) : (
            <p className="signal-aside-copy mt-3">
              {game.mode === "calm"
                ? "Complete a journey to set your first local best."
                : "Complete a paced run to set your first local best."}
            </p>
          )}
          <p className="signal-aside-meta mt-3">
            Game records compare gates, clean gates, accuracy, then active time.
            They stay separate from WPM, typing personal bests and public
            rankings.
          </p>
          {storageNotice && (
            <p className="signal-storage-notice mt-2">{storageNotice}</p>
          )}
          {Object.keys(records).length > 0 && (
            <button
              type="button"
              className="signal-btn-secondary mt-3 w-full"
              onClick={() => {
                replaceRecords({});
                try {
                  localStorage.removeItem(typingGameStorageKey(owner));
                  setStorageNotice("Local game bests cleared.");
                } catch {
                  setStorageNotice(
                    "Cleared for this visit; browser storage could not be changed.",
                  );
                }
              }}
            >
              Clear game bests
            </button>
          )}
        </section>

        <div className="signal-contract-note px-1">
          <p>No hull loss. No daily streak lock-in.</p>
          <p className="mt-1">Every run stays local to this workspace.</p>
        </div>
      </aside>
    </div>
  );
}
