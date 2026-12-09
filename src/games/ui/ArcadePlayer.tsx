import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  formatAccuracyDisplay,
  formatWpmDisplay,
  fromSessionResult,
} from '@/domain/metrics/canonical';
import type { KeyboardInputState, LiveKeyboardAttempt } from '@/lib/live-keyboard';
import type { SessionResult } from '@/lib/typing-core';
import { ArcadeMachine } from '../engine/arcade-machine';
import { ArcadeAudio, AUDIO_STORAGE_KEY, readAudioSettings } from '../engine/audio';
import { FixedLoop } from '../engine/loop';
import { arcadeData } from '../engine/records';
import type { GameDefinition, GameEvidence, GameOptions } from '../engine/types';
import {
  GameFeedbackBus,
  type EffectsIntensity,
} from '../feedback/bus';
import {
  GAME_LAYOUTS,
  GAME_LAYOUT_IDS,
  normalizeLayoutId,
  type GameLayoutId,
  type TypingInputController,
} from '../input';
import type {
  ArcadeCosmeticLoadout,
  GhostKeystrokeSample,
  PerKeySampleCount,
  PersonalBestDelta,
} from '../progression/arcade-progression';
import {
  COLORBLIND_PRESETS_LIST,
  GAME_THEME_TOKENS,
  buildThemeCssVariables,
  type ColorblindPreset,
} from '../theme/tokens';
import { ArcadeScene, type ArcadeSceneHandle } from './ArcadeScene';
import { ArcadeTutorial } from './ArcadeTutorial';
import { NativeGameInput } from './NativeGameInput';
import {
  RESULTS_KEYBOARD_GUARD_MS,
  computeArcadeGrade,
  extractWeakestKeysAndHeatmap,
  formatArcadeResultAccuracy,
  hasCompletedTutorial,
  isResultsKeyboardGuardActive,
  markTutorialCompleted,
  readRhythmOffsetMs,
} from './game-presentation';
import { targetFeedback } from './target-feedback';

const LazyRhythmCalibration = lazy(() => import('./RhythmCalibration'));
const LazyLiveKeyboard = lazy(() =>
  import('@/components/typing/LiveKeyboard').then((mod) => ({ default: mod.LiveKeyboard })),
);

const IDLE_KEYBOARD_INPUT: KeyboardInputState = Object.freeze({
  pressedCodes: Object.freeze([]),
  focused: false,
  composing: false,
  deadKey: false,
  capsLock: null,
});

const UI_SETTINGS_STORAGE_KEY = 'sparowtype.arcade.ui-settings.v1';

interface StoredUiSettings {
  textScale: number;
  reducedMotionOverride: boolean;
  effectsIntensity: EffectsIntensity;
  screenShake: boolean;
  colorblindPreset: ColorblindPreset;
  learnerKeyboard: boolean;
}

const DEFAULT_UI_SETTINGS: StoredUiSettings = {
  textScale: 1,
  reducedMotionOverride: false,
  effectsIntensity: 'full',
  screenShake: true,
  colorblindPreset: 'none',
  learnerKeyboard: false,
};

function readUiSettings(): StoredUiSettings {
  try {
    const raw = localStorage.getItem(UI_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_UI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StoredUiSettings>;
    const textScale =
      typeof parsed.textScale === 'number' && Number.isFinite(parsed.textScale)
        ? Math.max(0.9, Math.min(1.5, parsed.textScale))
        : 1;
    const effectsIntensity: EffectsIntensity =
      parsed.effectsIntensity === 'off' ||
      parsed.effectsIntensity === 'low' ||
      parsed.effectsIntensity === 'full'
        ? parsed.effectsIntensity
        : 'full';
    const colorblindPreset: ColorblindPreset =
      parsed.colorblindPreset && COLORBLIND_PRESETS_LIST.includes(parsed.colorblindPreset)
        ? parsed.colorblindPreset
        : 'none';
    return {
      textScale,
      reducedMotionOverride: Boolean(parsed.reducedMotionOverride),
      effectsIntensity,
      screenShake: parsed.screenShake !== false,
      colorblindPreset,
      learnerKeyboard: Boolean(parsed.learnerKeyboard),
    };
  } catch {
    return DEFAULT_UI_SETTINGS;
  }
}

export const IMMERSIVE_STORAGE_KEY = 'sparowtype.arcade.immersive.v1';

/** Full-screen play is a per-device choice; it defaults off so the page layout stays familiar. */
function readImmersivePreference(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(IMMERSIVE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeImmersivePreference(value: boolean): void {
  try {
    localStorage.setItem(IMMERSIVE_STORAGE_KEY, value ? '1' : '0');
  } catch {
    // Storage can be unavailable (private mode); the toggle still works for this run.
  }
}

export interface ArcadePlayerProps {
  options: Omit<GameOptions, 'now' | 'wallNow' | 'sessionId'>;
  definition: GameDefinition;
  reducedMotion: boolean;
  forceTutorial?: boolean;
  cosmetics?: ArcadeCosmeticLoadout | null;
  fallbackWeakKeys?: readonly string[];
  onExit: () => void;
  onFocusChange: (value: boolean) => void;
  onRetry: () => void;
  retrying: boolean;
  onCompleted?: (evidence: GameEvidence) => void | Promise<void>;
}

const formatNum = (value: number | null, digits = 0) =>
  value === null || !Number.isFinite(value) ? '—' : value.toFixed(digits);

export default function ArcadePlayer({
  options,
  definition,
  reducedMotion,
  forceTutorial = false,
  cosmetics = null,
  fallbackWeakKeys = [],
  onExit,
  onFocusChange,
  onRetry,
  retrying,
  onCompleted,
}: ArcadePlayerProps) {
  const [uiSettings, setUiSettings] = useState<StoredUiSettings>(readUiSettings);
  const [rhythmOffsetMs, setRhythmOffsetMs] = useState(
    () => options.audioOffsetMs ?? readRhythmOffsetMs(),
  );
  const [slowMode, setSlowMode] = useState(!!options.slowMode);
  const [calibrating, setCalibrating] = useState(false);
  const [pauseSettingsOpen, setPauseSettingsOpen] = useState(false);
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

  const effectiveReducedMotion =
    reducedMotion || osReducedMotion || uiSettings.reducedMotionOverride;

  const [machine] = useState(() => {
    const game = new ArcadeMachine({
      ...options,
      slowMode: !!options.slowMode,
      audioOffsetMs: options.audioOffsetMs ?? readRhythmOffsetMs(),
      now: () => performance.now(),
      wallNow: () => Date.now(),
      sessionId: crypto.randomUUID(),
    });
    game.start();
    return game;
  });

  const [view, setView] = useState(() => machine.view());
  const viewRef = useRef(view);
  viewRef.current = view;

  const [focus, setFocus] = useState(!!options.focusMode);
  const changeFocus = (value: boolean) => {
    setFocus(value);
    onFocusChange(value);
  };

  const [tutorialActive, setTutorialActive] = useState(
    () => forceTutorial || !hasCompletedTutorial(options.owner, options.gameId),
  );
  const [tutorialReplayNonce, setTutorialReplayNonce] = useState(0);

  const [allowRepeat, setAllowRepeat] = useState(!!options.allowRepeat);
  const [tabReleaseLock, setTabReleaseLock] = useState(!!options.tabReleaseLock);
  const [caseSensitive, setCaseSensitive] = useState(!!options.caseSensitive);
  const [layoutOverride, setLayoutOverride] = useState<GameLayoutId>(() =>
    normalizeLayoutId(options.keyboardLayout),
  );
  const [resumeCountdownLeft, setResumeCountdownLeft] = useState(0);
  const [resumeCountdownEnabled, setResumeCountdownEnabled] = useState(true);
  const [storageNotice, setStorageNotice] = useState('');
  const [exportNotice, setExportNotice] = useState('');
  const [liveAnnouncement, setLiveAnnouncement] = useState('Ready when you are.');
  const [pbDelta, setPbDelta] = useState<PersonalBestDelta | null>(null);
  const [lastKeyCode, setLastKeyCode] = useState<string | null>(null);
  const [lastLiveAttempt, setLastLiveAttempt] = useState<LiveKeyboardAttempt | null>(null);

  const [dataRevision] = useState(() => arcadeData.revision(options.owner));
  const [audioSettings, setAudioSettings] = useState(() => {
    try {
      return readAudioSettings(localStorage);
    } catch {
      return readAudioSettings();
    }
  });

  const sceneRef = useRef<ArcadeSceneHandle>(null);
  const audioRef = useRef<ArcadeAudio>();
  const feedbackBusRef = useRef<GameFeedbackBus | null>(null);
  if (!feedbackBusRef.current) {
    feedbackBusRef.current = new GameFeedbackBus({
      reducedMotion: effectiveReducedMotion,
      effectsIntensity: uiSettings.effectsIntensity,
      screenShakeEnabled: uiSettings.screenShake,
      seed: options.seed,
    });
  }

  const sentRef = useRef(false);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const inputControllerRef = useRef<TypingInputController | null>(null);
  const resumeGraceUntilRef = useRef(0);
  const playerRef = useRef<HTMLElement>(null);
  const [immersive, setImmersive] = useState(readImmersivePreference);
  const toggleImmersive = useCallback(() => {
    const next = !immersive;
    setImmersive(next);
    writeImmersivePreference(next);
    const element = playerRef.current;
    if (typeof document !== 'undefined') {
      // Browser full screen is a bonus on top of the in-page layout; refusals (iframes, iOS) are fine.
      if (next && element && !document.fullscreenElement && typeof element.requestFullscreen === 'function') {
        void element.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
      } else if (!next && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        void document.exitFullscreen().catch(() => undefined);
      }
    }
    // Keep typing without a click: return focus to the game input after the layout change.
    requestAnimationFrame(() =>
      (document.getElementById('arcade-native-input') as HTMLTextAreaElement | null)?.focus({ preventScroll: true }),
    );
  }, [immersive]);
  const dockRef = useRef<HTMLDivElement>(null);
  const attemptSeqRef = useRef(0);

  // Event-diffing refs for GameFeedbackBus & non-per-keystroke ARIA live region (§7 & §13)
  const prevStateRef = useRef({
    words: machine.words,
    score: machine.score,
    wave: machine.wave,
    hull: machine.hull,
    lockedId: machine.lockedId,
    strayCount: machine.strayCount,
    combo: machine.combo,
    bossCue: '',
    phase: machine.phase,
    lockedWordLen: 5,
  });

  machine.options.caseSensitive = caseSensitive;
  machine.options.keyboardLayout = layoutOverride;
  machine.options.slowMode = slowMode;
  machine.options.audioOffsetMs = rhythmOffsetMs;

  useEffect(() => {
    try {
      localStorage.setItem(UI_SETTINGS_STORAGE_KEY, JSON.stringify(uiSettings));
    } catch {
      // Keep UI settings in memory if storage is unavailable.
    }
    const bus = feedbackBusRef.current;
    if (bus) {
      bus.reducedMotion = effectiveReducedMotion;
      bus.effectsIntensity = uiSettings.effectsIntensity;
      bus.screenShakeEnabled = uiSettings.screenShake;
    }
  }, [uiSettings, effectiveReducedMotion]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () =>
      playerRef.current?.style.setProperty(
        '--arcade-viewport-height',
        `${Math.round(viewport?.height ?? innerHeight)}px`,
      );
    resize();
    viewport?.addEventListener('resize', resize);
    window.addEventListener('resize', resize);
    return () => {
      viewport?.removeEventListener('resize', resize);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const refresh = useCallback(() => {
    const nextView = machine.view();
    viewRef.current = nextView;
    setView(nextView);
  }, [machine]);

  const pause = useCallback(() => {
    if (machine.phase !== 'playing') return;
    machine.pause();
    setPauseSettingsOpen(false);
    setLiveAnnouncement('Game paused.');
    refresh();
  }, [machine, refresh]);

  useEffect(() => {
    const synth = new ArcadeAudio(audioSettings);
    audioRef.current = synth;
    feedbackBusRef.current?.setAudio(synth);
    return () => {
      feedbackBusRef.current?.setAudio(null);
      synth.dispose();
      audioRef.current = undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Background music: rhythm-typing has its own beat track, every other game gets
  // the procedural loop. Intensity follows the combo so the music builds with you.
  const musicComboLevel = view.combo >= 25 ? 2 : view.combo >= 10 ? 1 : 0;
  const syncMusic = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const phase = machine.phase;
    if (options.gameId === 'rhythm-typing' || audio.settings.muted || (phase !== 'playing' && phase !== 'paused')) {
      audio.stopMusic();
      return;
    }
    if (!audio.musicPlaying && phase === 'playing') audio.startMusic(definition.motif);
    audio.pauseMusic(phase === 'paused');
  }, [machine, options.gameId, definition.motif]);

  useEffect(() => {
    syncMusic();
  }, [syncMusic, view.phase, audioSettings.muted]);

  useEffect(() => {
    audioRef.current?.setMusicIntensity(musicComboLevel);
  }, [musicComboLevel]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.settings = audioSettings;
    try {
      localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(audioSettings));
    } catch {
      setStorageNotice('Sound preferences are temporary in this browser.');
    }
  }, [audioSettings]);

  const toggleSound = useCallback(async () => {
    const next = { ...audioSettings, muted: !audioSettings.muted };
    setAudioSettings(next);
    if (audioRef.current) {
      audioRef.current.settings = next;
      await audioRef.current.unlock();
      if (!next.muted) audioRef.current.motif(definition.motif);
      syncMusic();
    }
  }, [audioSettings, definition.motif, syncMusic]);

  // §7: `M` toggles mute when not typing inside `#arcade-native-input`
  useEffect(() => {
    const onMuteKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.key !== 'm' && event.key !== 'M') return;
      const target = event.target;
      if (
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (machine.phase === 'playing') return;
      event.preventDefault();
      void toggleSound();
    };
    window.addEventListener('keydown', onMuteKey);
    return () => window.removeEventListener('keydown', onMuteKey);
  }, [machine, toggleSound]);

  // §14: 120 Hz FixedLoop simulation + interpolated rendering + <= 10 Hz HUD state updates
  useEffect(() => {
    let lastUi = 0;
    let lastBeat = -1;
    const bus = feedbackBusRef.current!;
    const gameAccent = GAME_THEME_TOKENS[options.gameId].accentHex;

    const loop = new FixedLoop(
      (dt) => {
        if (machine.phase !== 'playing') return;
        if (performance.now() < resumeGraceUntilRef.current) return;

        const worldDt = bus.step(dt);
        if (worldDt > 0) {
          machine.step(worldDt);
        }

        const prev = prevStateRef.current;
        if (machine.hull < prev.hull) {
          bus.emit({ kind: 'damage-taken', t: machine.elapsedMs, amount: prev.hull - machine.hull });
          setLiveAnnouncement(`Hull integrity ${machine.hull} of 3.`);
          prev.hull = machine.hull;
        }
        if (machine.wave > prev.wave) {
          bus.emit({ kind: 'wave-clear', t: machine.elapsedMs, wave: machine.wave });
          setLiveAnnouncement(`Wave ${machine.wave} active.`);
          prev.wave = machine.wave;
        }
      },
      (alpha, frameMs) => {
        const nowMs = performance.now();
        inputControllerRef.current?.recordAnimationFrame(nowMs);
        sceneRef.current?.draw(frameMs, alpha);

        // Apply wrong-key dock nudge without React re-render
        if (dockRef.current) {
          const nudge = effectiveReducedMotion ? 0 : bus.dockNudgePx;
          dockRef.current.style.transform =
            Math.abs(nudge) > 0.05 ? `translateX(${nudge.toFixed(2)}px)` : '';
        }

        const remainingGrace = Math.max(
          0,
          Math.ceil((resumeGraceUntilRef.current - nowMs) / 1000),
        );
        setResumeCountdownLeft((prev) => (prev === remainingGrace ? prev : remainingGrace));

        // §8.4: Schedule Rhythm Typing beat pulses on AudioContext.currentTime
        if (
          machine.options.gameId === 'rhythm-typing' &&
          machine.phase === 'playing' &&
          machine.hasStarted
        ) {
          const beatIntervalMs = 60000 / machine.bpm;
          const adjustedElapsed = machine.elapsedMs - machine.options.audioOffsetMs!;
          const currentBeat = Math.floor(adjustedElapsed / beatIntervalMs);
          if (currentBeat >= 0 && currentBeat !== lastBeat) {
            lastBeat = currentBeat;
            audioRef.current?.scheduleBeatClick(0, currentBeat % 4 === 0);
          }
        }

        // Throttle HUD React updates to <= 10 Hz (>= 100 ms)
        if (nowMs - lastUi >= 100 || machine.phase === 'finished') {
          lastUi = nowMs;
          const nextView = machine.view();
          viewRef.current = nextView;
          const telegraph = nextView.bossTelegraph;
          if (telegraph && telegraph.label !== prevStateRef.current.bossCue) {
            prevStateRef.current.bossCue = telegraph.label;
            bus.emit({
              kind: 'boss-phase',
              t: machine.elapsedMs,
              phase: nextView.wave,
              cueText: telegraph.label,
              telegraphDurationMs: telegraph.remainingMs,
            });
            setLiveAnnouncement(`Boss telegraph: ${telegraph.label}.`);
          } else if (!telegraph) {
            prevStateRef.current.bossCue = '';
          }
          setView(nextView);
        }
        if (machine.phase === 'finished') loop.stop();
      },
      undefined,
      120,
    );

    loop.start();
    const hidden = () => {
      if (document.visibilityState === 'hidden') pause();
    };
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', hidden);
    void gameAccent;
    return () => {
      loop.stop();
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [machine, options.gameId, pause, effectiveReducedMotion]);

  // Persist finished run to both `arcadeData` (local E2E contract) and `arcade-progression.ts` (PB delta, ghost, streak)
  useEffect(() => {
    if (!view.evidence || sentRef.current) return;
    sentRef.current = true;
    const ev = view.evidence;

    if (dataRevision !== arcadeData.revision(options.owner)) {
      machine.discard();
      refresh();
      setStorageNotice(
        'The run was discarded because this workspace’s arcade data was cleared.',
      );
      return;
    }

    const saved = arcadeData.save(options.owner, ev, undefined, dataRevision);
    setStorageNotice(saved.error ?? 'Saved locally in your arcade history.');

    const canonicalEv = fromSessionResult(ev.session);
    const gradeEval = computeArcadeGrade({
      accuracy: ev.session.metrics.inputAccuracy,
      netWpm: canonicalEv.netWpm,
      difficulty: ev.difficulty,
      targetWpm: options.medianWpm,
      completedWords: ev.completedWords,
      insertionAttempts: ev.session.metrics.insertionAttempts,
    });
    setLiveAnnouncement(
      `Run complete. Grade ${gradeEval.grade}, score ${ev.score.toLocaleString()}.`,
    );

    // Build perKeyStats & ghost log for arcade-progression
    const perKeyStats: Record<string, PerKeySampleCount> = {};
    if (ev.keyStats) {
      for (const [k, stat] of Object.entries(ev.keyStats)) {
        if (stat.attempts > 0) {
          perKeyStats[k] = {
            attempts: stat.attempts,
            correct: Math.max(0, stat.attempts - stat.errors),
          };
        }
      }
    }
    const keystrokeLog: GhostKeystrokeSample[] = ev.session.events
      .slice(0, 5000)
      .map((item) => ({
        t: item.offsetMs,
        kind: item.type === 'submit' ? 'commit' : item.end > item.start && !item.text ? 'backspace' : 'char',
        char: item.text || undefined,
      }));

    void import('../progression/arcade-progression')
      .then((mod) =>
        mod.saveArcadeRun(
          options.owner,
          {
            runId: ev.session.clientSessionId,
            ownerId: options.owner,
            gameId: ev.gameId,
            difficulty: ev.difficulty,
            variant: ev.variant,
            finishedAt: ev.session.finishedAtWall,
            score: ev.score,
            wpm: canonicalEv.netWpm,
            accuracy: ev.session.metrics.inputAccuracy,
            elapsedMs: ev.session.elapsedMs,
            completedWords: ev.completedWords,
            strayKeys: ev.strayCount ?? 0,
            maxWaveClearedCleanly: machine.hull === 3 ? Math.max(0, machine.wave - 1) : 0,
            dailyStagesCompleted:
              ev.gameId === 'daily-gauntlet' && view.playerProgress >= 0.99 ? 3 : 0,
            beatOwnPbGhost:
              ev.gameId === 'ghost-gp' &&
              view.ghostProgress !== null &&
              view.playerProgress > view.ghostProgress,
            perKeyStats,
            priorWeakKeys: fallbackWeakKeys,
            keystrokeLog,
          },
          {
            syncAdapter: mod.defaultSignedInArcadeSyncAdapter(options.owner),
          },
        ),
      )
      .then((res) => {
        setPbDelta(res.pbDelta);
        if (res.pbDelta.isNewPersonalBest) {
          feedbackBusRef.current?.emit({
            kind: 'personal-best',
            t: performance.now(),
            newBest: ev.score,
            isResultsScreen: true,
          });
        }
      })
      .catch(() => {
        // Local `arcadeData` record is already retained above.
      });

    void Promise.resolve(onCompleted?.(ev)).catch(() =>
      setStorageNotice('Local arcade result retained. Progression could not be updated.'),
    );
    resultHeadingRef.current?.focus({ preventScroll: true });
  }, [
    view.evidence,
    view.playerProgress,
    view.ghostProgress,
    options.owner,
    options.medianWpm,
    fallbackWeakKeys,
    onCompleted,
    dataRevision,
    machine,
    refresh,
  ]);

  useEffect(
    () =>
      arcadeData.subscribe((owner, kind, sessionId) => {
        if (
          owner === options.owner &&
          (kind === 'clear' ||
            (kind === 'remove' &&
              (options.ghost?.clientSessionId === sessionId ||
                machine.bridge.controller.configuration.clientSessionId === sessionId)))
        ) {
          sentRef.current = true;
          machine.discard();
          refresh();
          setStorageNotice(
            kind === 'clear'
              ? 'This owner’s local arcade data has been cleared.'
              : 'The selected replay was deleted. This run was discarded.',
          );
        }
      }, options.owner),
    [machine, options.owner, options.ghost, refresh],
  );

  const resume = useCallback(() => {
    setPauseSettingsOpen(false);
    setCalibrating(false);
    machine.resume();
    if (resumeCountdownEnabled && !effectiveReducedMotion && machine.hasStarted) {
      resumeGraceUntilRef.current = performance.now() + 3000;
      setResumeCountdownLeft(3);
    } else {
      resumeGraceUntilRef.current = 0;
      setResumeCountdownLeft(0);
    }
    setLiveAnnouncement('Resumed.');
    refresh();
    void audioRef.current?.unlock();
    requestAnimationFrame(() =>
      document.getElementById('arcade-native-input')?.focus({ preventScroll: true }),
    );
  }, [machine, effectiveReducedMotion, refresh, resumeCountdownEnabled]);

  useEffect(() => {
    if (view.phase !== 'paused' || pauseSettingsOpen || calibrating) return;
    const onPausedKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLButtonElement ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLAnchorElement ||
        (target instanceof HTMLElement && target.tagName === 'SUMMARY')
      ) {
        return;
      }
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        resume();
      }
    };
    window.addEventListener('keydown', onPausedKey);
    return () => window.removeEventListener('keydown', onPausedKey);
  }, [view.phase, pauseSettingsOpen, calibrating, resume]);

  const finish = () => {
    machine.finish();
    refresh();
  };

  const replayTutorial = () => {
    setTutorialReplayNonce((n) => n + 1);
    setTutorialActive(true);
    if (machine.phase === 'paused') {
      resume();
    } else {
      requestAnimationFrame(() =>
        document.getElementById('arcade-native-input')?.focus({ preventScroll: true }),
      );
    }
  };

  const handleKeyFeedback = useCallback(
    (correct: boolean, code?: string | null, typedChar?: string) => {
      resumeGraceUntilRef.current = 0;
      const bus = feedbackBusRef.current!;
      const prev = prevStateRef.current;
      const t = machine.elapsedMs || performance.now();
      const gameAccent = GAME_THEME_TOKENS[options.gameId].accentHex;

      if (code !== undefined) setLastKeyCode(code);
      if (typedChar) {
        attemptSeqRef.current += 1;
        setLastLiveAttempt({
          typed: typedChar,
          expected: machine.bridge.target[0],
          correct,
          eventSequence: attemptSeqRef.current,
          provenance: 'keyboard',
          code: code ?? null,
        });
      }

      const lockedEntity = machine.pool.get(machine.lockedId);
      if (lockedEntity) {
        prev.lockedWordLen = lockedEntity.word.length;
      }

      if (machine.strayCount > prev.strayCount) {
        prev.strayCount = machine.strayCount;
        prev.combo = machine.combo;
        bus.emit({ kind: 'stray-key', t });
        return;
      }

      if (correct) {
        if (machine.lockedId !== null && machine.lockedId !== prev.lockedId) {
          bus.emit({ kind: 'lock-on', t, targetId: machine.lockedId });
        }
        bus.emit({ kind: 'correct-key', t, streak: machine.combo });

        if (machine.words > prev.words) {
          const scoreDelta = Math.max(10, machine.score - prev.score);
          const canvasEl = playerRef.current?.querySelector('.arcade-canvas');
          const cw = canvasEl?.clientWidth ?? 640;
          const ch = canvasEl?.clientHeight ?? 240;
          bus.emit({
            kind: 'word-destroyed',
            t,
            x: machine.lastHitX * cw,
            y: 38 + machine.lastHitY * Math.max(1, ch - 92),
            wordLength: prev.lockedWordLen,
            scoreDelta,
            colorHex: gameAccent,
          });
          prev.words = machine.words;
          prev.score = machine.score;
        }

        if (
          machine.combo !== prev.combo &&
          (machine.combo === 10 || machine.combo === 25 || machine.combo === 50 || machine.combo === 100)
        ) {
          bus.emit({ kind: 'combo-milestone', t, combo: machine.combo });
        }
      } else {
        bus.emit({ kind: 'wrong-key', t });
      }

      prev.lockedId = machine.lockedId;
      prev.combo = machine.combo;
    },
    [machine, options.gameId],
  );

  const target = machine.bridge.target;
  const upcomingWord =
    view.currentWord ||
    (!['word-invaders', 'key-tower'].includes(options.gameId) ? view.entities[0]?.word : '');
  const selectedKind = view.entities.find((entity) => entity.id === view.lockedId)?.kind;
  const targetProgress = useMemo(
    () => targetFeedback(target, view.draft, view.currentWord),
    [target, view.draft, view.currentWord],
  );

  const themeVars = useMemo(
    () => buildThemeCssVariables(options.gameId, uiSettings.colorblindPreset),
    [options.gameId, uiSettings.colorblindPreset],
  );

  const comboCount = options.gameId === 'rhythm-typing' ? view.rhythmCombo : view.combo;
  const multiplierValue = Math.min(3.0, 1 + 0.1 * Math.floor(comboCount / 10));
  const filledChambers = Math.min(6, Math.floor((comboCount % 10) * 0.6 + (comboCount >= 10 ? 1 : 0)));

  const renderSettingsFields = (idPrefix: string) => (
    <div className="arcade-settings-grid">
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={focus}
          onChange={(event) => changeFocus(event.target.checked)}
        />
        <span>Focus Mode</span>
      </label>
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={slowMode}
          onChange={(event) => setSlowMode(event.target.checked)}
        />
        <span>Slow mode (0.75×)</span>
      </label>
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={uiSettings.reducedMotionOverride}
          onChange={(event) =>
            setUiSettings({ ...uiSettings, reducedMotionOverride: event.target.checked })
          }
        />
        <span>Reduced motion</span>
      </label>
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={uiSettings.screenShake}
          onChange={(event) =>
            setUiSettings({ ...uiSettings, screenShake: event.target.checked })
          }
        />
        <span>Screen shake</span>
      </label>
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={caseSensitive}
          onChange={(event) => setCaseSensitive(event.target.checked)}
        />
        <span>Case-sensitive mode</span>
      </label>
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={allowRepeat}
          onChange={(event) => setAllowRepeat(event.target.checked)}
        />
        <span>Allow key repeat</span>
      </label>
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={tabReleaseLock}
          onChange={(event) => setTabReleaseLock(event.target.checked)}
        />
        <span>Tab releases lock</span>
      </label>
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={resumeCountdownEnabled}
          onChange={(event) => setResumeCountdownEnabled(event.target.checked)}
        />
        <span>Resume countdown (3-2-1)</span>
      </label>
      <label className="arcade-setting-toggle">
        <input
          type="checkbox"
          checked={uiSettings.learnerKeyboard}
          onChange={(event) =>
            setUiSettings({ ...uiSettings, learnerKeyboard: event.target.checked })
          }
        />
        <span>Learner keyboard guide</span>
      </label>

      <label className="arcade-setting-field">
        <span>Text scale ({Math.round(uiSettings.textScale * 100)}%)</span>
        <input
          aria-label={idPrefix === 'menu' ? 'Text scale' : 'Pause text scale'}
          type="range"
          min="0.9"
          max="1.5"
          step="0.05"
          value={uiSettings.textScale}
          onChange={(event) =>
            setUiSettings({ ...uiSettings, textScale: Number(event.target.value) })
          }
        />
      </label>

      <label className="arcade-setting-field">
        <span>Effects</span>
        <select
          aria-label={idPrefix === 'menu' ? 'Effects intensity' : 'Pause effects intensity'}
          value={uiSettings.effectsIntensity}
          onChange={(event) =>
            setUiSettings({
              ...uiSettings,
              effectsIntensity: event.target.value as EffectsIntensity,
            })
          }
        >
          <option value="full">Full vector particles</option>
          <option value="low">Low intensity</option>
          <option value="off">Off · static markers</option>
        </select>
      </label>

      <label className="arcade-setting-field">
        <span>Colorblind</span>
        <select
          aria-label={idPrefix === 'menu' ? 'Colorblind preset' : 'Pause colorblind preset'}
          value={uiSettings.colorblindPreset}
          onChange={(event) =>
            setUiSettings({
              ...uiSettings,
              colorblindPreset: event.target.value as ColorblindPreset,
            })
          }
        >
          <option value="none">Standard phosphor</option>
          <option value="deuteranopia">Deuteranopia</option>
          <option value="protanopia">Protanopia</option>
          <option value="tritanopia">Tritanopia</option>
        </select>
      </label>

      <label className="arcade-setting-field">
        <span>Layout</span>
        <select
          aria-label={idPrefix === 'menu' ? 'Game keyboard layout' : 'Pause keyboard layout'}
          value={layoutOverride}
          onChange={(event) => setLayoutOverride(event.target.value as GameLayoutId)}
        >
          {GAME_LAYOUT_IDS.map((id) => (
            <option key={id} value={id}>
              {GAME_LAYOUTS[id].label}
            </option>
          ))}
        </select>
      </label>

      <div className="arcade-flash-guard-badge" role="note">
        <span>Flash limiter</span>
        <strong>Always active — max 2/s</strong>
      </div>

      <div className="arcade-audio-controls">
        <button
          type="button"
          className="forge-button-secondary"
          aria-pressed={!audioSettings.muted}
          onClick={() => void toggleSound()}
        >
          {audioSettings.muted ? 'Enable sound' : 'Mute sound'}
        </button>
        <label className="arcade-setting-field">
          <span>Volume</span>
          <input
            aria-label={idPrefix === 'menu' ? 'Game sound volume' : 'Master sound volume'}
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={audioSettings.volume}
            onChange={(event) => {
              const v = Number(event.target.value);
              setAudioSettings({ ...audioSettings, volume: v, masterVolume: v });
            }}
          />
        </label>
        <label className="arcade-setting-field">
          <span>Music</span>
          <input
            aria-label={idPrefix === 'menu' ? 'Music volume' : 'Pause music volume'}
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={audioSettings.musicVolume ?? 0.6}
            onChange={(event) =>
              setAudioSettings({ ...audioSettings, musicVolume: Number(event.target.value) })
            }
          />
        </label>
        <label className="arcade-setting-field">
          <span>SFX</span>
          <input
            aria-label={idPrefix === 'menu' ? 'SFX volume' : 'Pause SFX volume'}
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={audioSettings.sfxVolume ?? 0.85}
            onChange={(event) =>
              setAudioSettings({ ...audioSettings, sfxVolume: Number(event.target.value) })
            }
          />
        </label>
      </div>

      <button
        type="button"
        className="forge-button-secondary"
        onClick={() => {
          if (machine.phase === 'playing') pause();
          setCalibrating(true);
        }}
      >
        Calibrate audio offset ({rhythmOffsetMs >= 0 ? `+${rhythmOffsetMs}` : rhythmOffsetMs}ms)
      </button>
    </div>
  );

  return (
    <section
      ref={playerRef}
      className={immersive && view.phase !== 'finished' ? 'arcade-player is-immersive' : 'arcade-player'}
      data-immersive={immersive && view.phase !== 'finished' ? 'true' : 'false'}
      aria-label={`${definition.name} local practice`}
      style={
        {
          ...themeVars,
          '--game-accent': GAME_THEME_TOKENS[options.gameId].accentHex,
        } as CSSProperties
      }
      onPointerDown={() => void audioRef.current?.unlock().then(syncMusic)}
      onKeyDownCapture={() => void audioRef.current?.unlock().then(syncMusic)}
    >
      <div className={view.phase !== 'finished' ? 'arcade-cockpit-bezel' : 'arcade-result-topbar'}>
        <div className="arcade-toolbar">
          <span className="arcade-run-state">
            <span data-phase={view.phase} />
            {view.phase === 'finished'
              ? 'Run complete'
              : view.phase === 'paused'
                ? 'Paused'
                : view.clockStarted
                  ? 'In play'
                  : 'Ready when you are'}
          </span>
          <details className="arcade-play-settings">
            <summary>Game options</summary>
            {renderSettingsFields('menu')}
          </details>
          {view.phase !== 'finished' && (
            <button
              type="button"
              className="forge-button-secondary arcade-immersive-toggle"
              aria-pressed={immersive}
              onClick={toggleImmersive}
            >
              {immersive ? 'Exit full screen' : 'Full screen'}
            </button>
          )}
          {view.phase === 'playing' && (
            <button type="button" className="forge-button-secondary" onClick={pause}>
              Pause
            </button>
          )}
          {view.phase === 'paused' && (
            <button type="button" className="forge-button" onClick={resume}>
              Resume typing
            </button>
          )}
          {view.phase !== 'finished' && (
            <button type="button" className="forge-button-secondary" onClick={finish}>
              End run
            </button>
          )}
        </div>

        {view.phase !== 'finished' && (
          <dl className="arcade-metrics">
            <div>
              <dt>WPM</dt>
              <dd>{formatWpmDisplay(view.wpm, view.elapsedMs)}</dd>
            </div>
            <div>
              <dt>Accuracy</dt>
              <dd>{view.accuracy === null ? '—' : formatAccuracyDisplay(view.accuracy)}</dd>
            </div>
            <div>
              <dt>Game score</dt>
              <dd>{view.score.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Words</dt>
              <dd>{view.words}</dd>
            </div>
            <div>
              <dt>Active time</dt>
              <dd>
                {(view.elapsedMs / 1000).toFixed(1)}
                <small>s</small>
              </dd>
            </div>
          </dl>
        )}
      </div>

      {view.phase !== 'finished' && (
        <>
          <div className="arcade-board">
            <div className="arcade-state-row">
              <span>
                {['word-invaders', 'key-tower'].includes(options.gameId)
                  ? `Hull ${view.hull} / 3 · wave ${view.wave}${options.gameId === 'word-invaders' ? ` · EMP ${view.empCharges ?? 0}` : ''}`
                  : options.gameId === 'lava-rise'
                    ? `Ledges ${view.platforms} · lava ${Math.round(view.lava * 100)}%${view.heatShield ? ` · shield ${Math.round(view.heatShield * 100)}%` : ''}`
                    : options.gameId === 'snake-words'
                      ? `Length ${view.snake.length} · ${view.direction}`
                      : options.gameId === 'boss-duel'
                        ? `90s precision duel · ≥95% accuracy${view.bossTelegraph ? ` · ▲ ${view.bossTelegraph.label}` : ''}`
                        : options.gameId === 'daily-gauntlet'
                          ? `UTC 3-stage gauntlet · ${options.runMode === 'ranked' ? 'Ranked' : 'Practice'}`
                          : options.gameId === 'ghost-gp'
                            ? 'Credited progress · Backspace active'
                            : `${machine.bpm} BPM · offset ${rhythmOffsetMs >= 0 ? `+${rhythmOffsetMs}` : rhythmOffsetMs}ms`}
              </span>
              <span className="arcade-multiplier-hud">
                <span
                  className="arcade-chamber-meter"
                  aria-hidden="true"
                  title="Accuracy streak multiplier chambers"
                >
                  {Array.from({ length: 6 }, (_, idx) => (
                    <i key={idx} data-filled={idx < filledChambers ? 'true' : 'false'} />
                  ))}
                </span>
                <span>
                  ×{multiplierValue.toFixed(1)} ·{' '}
                  {options.gameId === 'rhythm-typing'
                    ? `Beat combo ${view.rhythmCombo}`
                    : `Combo ${view.combo}`}
                </span>
              </span>
            </div>

            <div
              className="arcade-scene-shell"
              onClick={() => {
                // In full screen the input is invisible: a tap on the playfield opens typing,
                // inside the user gesture so phones raise their keyboard.
                if (!immersive || view.phase !== 'playing') return;
                (document.getElementById('arcade-native-input') as HTMLTextAreaElement | null)?.focus({ preventScroll: true });
              }}
            >
              <ArcadeTutorial
                gameId={options.gameId}
                active={tutorialActive && view.phase !== 'paused'}
                paused={view.phase !== 'playing'}
                locked={view.lockedId !== null}
                wordsCompleted={view.words}
                replayNonce={tutorialReplayNonce}
                onComplete={() => {
                  markTutorialCompleted(options.owner, options.gameId);
                  setTutorialActive(false);
                }}
                onSkip={() => {
                  markTutorialCompleted(options.owner, options.gameId);
                  setTutorialActive(false);
                }}
              />

              <ArcadeScene
                ref={sceneRef}
                machine={machine}
                viewRef={viewRef}
                feedbackBus={feedbackBusRef.current!}
                draft={view.draft}
                accent={GAME_THEME_TOKENS[options.gameId].accentHex}
                reducedMotion={effectiveReducedMotion}
                focusMode={focus}
                textScale={uiSettings.textScale}
                colorblindPreset={uiSettings.colorblindPreset}
                cosmetics={cosmetics}
                playerProgress={view.playerProgress}
                bossProgress={view.bossProgress}
              />

              {!view.clockStarted && view.phase === 'playing' && (
                <div className="arcade-ready-hint">
                  <span>READY</span>
                  <p>Type your first character to start the clock and moving targets.</p>
                </div>
              )}

              {resumeCountdownLeft > 0 && view.phase === 'playing' && (
                <div className="arcade-ready-hint">
                  <span>RESUMING IN {resumeCountdownLeft}…</span>
                  <p>Type any target key to continue immediately.</p>
                </div>
              )}

              {view.phase === 'paused' && (
                <div className="arcade-paused" role="dialog" aria-label="Game paused">
                  {calibrating ? (
                    <Suspense fallback={<p role="status">Loading audio calibration…</p>}>
                      <LazyRhythmCalibration
                        valueMs={rhythmOffsetMs}
                        reducedMotion={effectiveReducedMotion}
                        onChange={(nextOffset) => setRhythmOffsetMs(nextOffset)}
                        onClose={() => setCalibrating(false)}
                      />
                    </Suspense>
                  ) : pauseSettingsOpen ? (
                    <div className="arcade-pause-settings-panel">
                      <div className="arcade-pause-settings-head">
                        <strong>Game settings</strong>
                        <button
                          type="button"
                          className="forge-button-secondary"
                          onClick={() => setPauseSettingsOpen(false)}
                        >
                          Back to pause
                        </button>
                      </div>
                      {renderSettingsFields('pause')}
                    </div>
                  ) : (
                    <>
                      <span className="arcade-scope">PAUSED · ZERO WORLD MOTION</span>
                      <strong>Paused. Take the time you need.</strong>
                      <div className="arcade-pause-actions">
                        <button type="button" className="forge-button" onClick={resume}>
                          Resume typing
                        </button>
                        <button
                          type="button"
                          className="forge-button-secondary"
                          onClick={onRetry}
                          disabled={retrying}
                        >
                          Restart
                        </button>
                        <button
                          type="button"
                          className="forge-button-secondary"
                          onClick={() => setPauseSettingsOpen(true)}
                        >
                          Settings
                        </button>
                        <button
                          type="button"
                          className="forge-button-secondary"
                          onClick={replayTutorial}
                        >
                          Tutorial
                        </button>
                        <button
                          type="button"
                          className="forge-button-secondary"
                          onClick={onExit}
                        >
                          Choose another run
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div
              ref={dockRef}
              className="arcade-typing-dock"
              data-locked={view.lockedId !== null ? 'true' : 'false'}
              data-error={view.incorrectKey ? 'true' : 'false'}
            >
              <div className="arcade-word-progress" aria-hidden="true">
                <span
                  style={{
                    width: `${
                      targetProgress.totalUnits > 0
                        ? Math.min(100, (targetProgress.matchedUnits / targetProgress.totalUnits) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className={view.incorrectKey ? 'arcade-key-feedback is-error' : 'arcade-key-feedback'}>
                <div>
                  <span className="arcade-target-caption">
                    {view.lockedId !== null
                      ? `LOCKED TARGET${selectedKind && selectedKind !== 'word' ? ` · ${selectedKind.toUpperCase()}` : ''}`
                      : 'NEXT TARGET'}
                  </span>
                  <strong>
                    {view.lockedId !== null ? (
                      <>
                        <span className="arcade-target-prefix">{targetProgress.matched}</span>
                        <span className="arcade-target-next">{targetProgress.next}</span>
                        {targetProgress.remaining}
                      </>
                    ) : (
                      upcomingWord || 'Choose a visible word'
                    )}
                  </strong>
                </div>
                <span className="arcade-last-key">
                  {view.actualKey ? (
                    <>
                      <kbd>{view.actualKey === ' ' ? 'Space' : view.actualKey}</kbd>
                      {view.incorrectKey ? (
                        <span>incorrect attempt recorded</span>
                      ) : (
                        <span>✓ exact character</span>
                      )}
                    </>
                  ) : (
                    <span>
                      Exact letters.
                      <br />
                      Steady cadence.
                    </span>
                  )}
                </span>
              </div>
              <NativeGameInput
                machine={machine}
                bridgeDraft={view.draft}
                refresh={refresh}
                onPause={pause}
                allowRepeat={allowRepeat}
                tabReleaseLock={tabReleaseLock}
                layoutOverride={layoutOverride}
                onControllerReady={(ctrl) => {
                  inputControllerRef.current = ctrl;
                }}
                onCorrect={handleKeyFeedback}
              />
            </div>
          </div>

          <details className="arcade-target-alternative">
            <summary>Available target words · text alternative</summary>
            <ul>
              {view.entities.map((entity) => (
                <li key={entity.id}>
                  {entity.kind === 'phantom' && view.elapsedMs - entity.spawnedAt >= 1500
                    ? `${entity.word.slice(0, 2)}${'·'.repeat(entity.word.length - 2)} — memory target`
                    : entity.word}{' '}
                  · {entity.kind} · lane {entity.lane + 1} · {Math.round(entity.y * 100)}% toward base
                  {entity.id === view.lockedId ? ' · locked' : ''}
                </li>
              ))}
            </ul>
          </details>

          {options.gameId === 'lava-rise' && view.upcomingWords && view.upcomingWords.length > 0 && (
            <div className="arcade-upcoming-strip" aria-label="Upcoming ledges">
              <span className="arcade-scope">NEXT 3 LEDGES</span>
              {view.upcomingWords.slice(0, 3).map((word, idx) => (
                <code key={`${word}-${idx}`}>
                  +{idx + 1} {word}
                </code>
              ))}
            </div>
          )}

          {uiSettings.learnerKeyboard && (
            <div className="arcade-learner-keyboard">
              <Suspense fallback={null}>
                <LazyLiveKeyboard
                  layout={layoutOverride}
                  language="en"
                  input={IDLE_KEYBOARD_INPUT}
                  pressedCode={lastKeyCode}
                  expectedCharacter={
                    view.lockedId !== null
                      ? targetProgress.next || null
                      : upcomingWord
                        ? upcomingWord[0]
                        : null
                  }
                  lastAttempt={lastLiveAttempt}
                  enlargeExpectedHitbox={!!options.mobile}
                  visible={uiSettings.learnerKeyboard}
                  fingerGuide={true}
                  reducedMotion={effectiveReducedMotion}
                  onVisibilityChange={(visible) =>
                    setUiSettings({ ...uiSettings, learnerKeyboard: visible })
                  }
                  onVirtualKey={(char, code) => {
                    if (machine.phase !== 'playing') return;
                    const t = performance.now();
                    if (code === 'Backspace' || char === 'Backspace') {
                      machine.enqueueIntent({ kind: 'backspace', t });
                      machine.flushIntents();
                      refresh();
                      return;
                    }
                    if (code === 'Enter' || char === '\n') {
                      if (options.gameId === 'word-invaders') {
                        machine.enqueueIntent({ kind: 'special', action: 'emp', t });
                      } else if (options.gameId === 'boss-duel') {
                        machine.enqueueIntent({ kind: 'commit', t });
                      } else {
                        return;
                      }
                      machine.flushIntents();
                      refresh();
                      return;
                    }
                    if (code === 'Tab' || char === '\t') {
                      if (tabReleaseLock) {
                        machine.enqueueIntent({ kind: 'special', action: 'release-lock', t });
                        machine.flushIntents();
                        refresh();
                      }
                      return;
                    }
                    machine.enqueueIntent({
                      kind: 'char',
                      char,
                      code: code || null,
                      t,
                      source: 'soft',
                    });
                    const fb = machine.flushIntents();
                    if (fb !== null) handleKeyFeedback(fb, code || null, char);
                    refresh();
                  }}
                />
              </Suspense>
            </div>
          )}

          {options.gameId === 'ghost-gp' && (
            <div className="arcade-tracks" aria-label="Local race progress">
              <label>
                You <progress max={1} value={view.playerProgress} />
                {Math.round(view.playerProgress * 100)}%
              </label>
              {view.ghostProgress === null ? (
                <p>No own replay selected. The other cars are modelled BOT practice.</p>
              ) : (
                <label>
                  Your actual replay · LOCAL GHOST <progress max={1} value={view.ghostProgress} />
                  {Math.round(view.ghostProgress * 100)}%
                </label>
              )}
              {view.bots.map((bot) => (
                <label key={bot.name}>
                  {bot.name} · BOT <progress max={1} value={bot.progress} />
                  {Math.round(bot.progress * 100)}%
                </label>
              ))}
              <p>
                Draft and nitro effects change car presentation only. Placements never use a cosmetic
                boost.
              </p>
            </div>
          )}

          {options.gameId === 'boss-duel' && (
            <div className="arcade-tracks">
              <label>
                You · measured progress <progress max={1} value={view.playerProgress} />
              </label>
              <label>
                BOT boss · 105% of {options.medianWpm ?? 35} WPM baseline{' '}
                <progress max={1} value={view.bossProgress} />
              </label>
            </div>
          )}

          {options.gameId === 'key-tower' && (
            <div className="arcade-tools">
              <span>
                In-run scrap: {view.scrap} · press 1, 2 or 3 or click between waves
              </span>
              {view.towers.map((level, lane) => (
                <button
                  type="button"
                  className="forge-button-secondary"
                  key={lane}
                  disabled={view.scrap < 15 || level >= 3 || !machine.canUpgrade}
                  onClick={() => {
                    machine.upgrade(lane);
                    refresh();
                  }}
                >
                  Upgrade lane {lane + 1} · 15 scrap · level {level}
                </button>
              ))}
            </div>
          )}

          {['word-invaders', 'key-tower'].includes(options.gameId) && (
            <div className="arcade-tools">
              {(['slow', 'bomb', 'shield'] as const).map((type) => (
                <button
                  type="button"
                  className="forge-button-secondary"
                  key={type}
                  disabled={!view.powerups[type] || view.phase !== 'playing'}
                  onClick={() => {
                    machine.usePowerup(type);
                    refresh();
                  }}
                >
                  {type === 'slow'
                    ? 'Slow-Mo · 6s'
                    : type === 'bomb'
                      ? 'Clear short words'
                      : 'Arm shield'}{' '}
                  ({view.powerups[type]})
                </button>
              ))}
            </div>
          )}

          {view.focusSuggested && !focus && (
            <p className="arcade-suggestion">
              High visual density detected.{' '}
              <button
                type="button"
                className="forge-button-secondary"
                onClick={() => changeFocus(true)}
              >
                Enable quieter Focus Mode
              </button>
            </p>
          )}
        </>
      )}

      {/* §13: Polite ARIA live region announces wave, hull damage, completion, and discard notices — NEVER per keystroke */}
      <p
        className={
          view.phase === 'finished' && !view.evidence
            ? 'arcade-discard-banner'
            : 'sr-only arcade-live-status'
        }
        role="status"
        aria-live="polite"
      >
        {view.phase === 'finished' && !view.evidence ? view.notice : liveAnnouncement}
      </p>

      {view.evidence && (
        <ArcadeResult
          evidence={view.evidence}
          pbDelta={pbDelta}
          layout={layoutOverride}
          reducedMotion={effectiveReducedMotion}
          targetWpm={options.medianWpm}
          fallbackWeakKeys={fallbackWeakKeys}
          headingRef={resultHeadingRef}
          onExit={onExit}
          onRetry={onRetry}
          retrying={retrying}
          onShare={() =>
            void import('./share')
              .then((mod) => mod.shareArcadeCard(view.evidence!))
              .catch(() =>
                setExportNotice(
                  'Image export is unavailable in this browser. JSON remains available.',
                ),
              )
          }
        />
      )}

      {view.phase === 'finished' && !view.evidence && (
        <button type="button" className="forge-button" onClick={onExit}>
          Choose another run
        </button>
      )}

      {(storageNotice || exportNotice) && (
        <p className="arcade-contract" role="status">
          {storageNotice} {exportNotice}
        </p>
      )}
    </section>
  );
}

interface ArcadeResultProps {
  readonly evidence: GameEvidence;
  readonly pbDelta: PersonalBestDelta | null;
  readonly layout: string;
  readonly reducedMotion: boolean;
  readonly targetWpm?: number;
  readonly fallbackWeakKeys: readonly string[];
  readonly headingRef: RefObject<HTMLHeadingElement>;
  readonly onExit: () => void;
  readonly onRetry: () => void;
  readonly retrying: boolean;
  readonly onShare: () => void;
}

function ArcadeResult({
  evidence,
  pbDelta,
  layout,
  reducedMotion,
  targetWpm,
  fallbackWeakKeys,
  headingRef,
  onExit,
  onRetry,
  retrying,
  onShare,
}: ArcadeResultProps) {
  const navigate = useNavigate();
  const metrics = evidence.session.metrics;
  const canonical = useMemo(() => fromSessionResult(evidence.session), [evidence.session]);

  const allCorrect =
    metrics.insertionAttempts > 0 && metrics.incorrectAttempts === 0;
  const accuracyText = formatArcadeResultAccuracy(metrics.inputAccuracy, allCorrect);

  const gradeEval = useMemo(
    () =>
      computeArcadeGrade({
        accuracy: metrics.inputAccuracy,
        netWpm: canonical.netWpm,
        difficulty: evidence.difficulty,
        targetWpm,
        completedWords: evidence.completedWords,
        insertionAttempts: metrics.insertionAttempts,
      }),
    [
      metrics.inputAccuracy,
      canonical.netWpm,
      evidence.difficulty,
      targetWpm,
      evidence.completedWords,
      metrics.insertionAttempts,
    ],
  );

  const keyTelemetry = useMemo(
    () => extractWeakestKeysAndHeatmap(evidence, fallbackWeakKeys),
    [evidence, fallbackWeakKeys],
  );

  const hasHeatmapData = Object.keys(keyTelemetry.heatmap).length > 0;
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [replayOpen, setReplayOpen] = useState(false);

  // §10: 400 ms post-results keyboard input guard + visible Retry progress bar
  const mountedAtRef = useRef(0);
  const [guardProgress, setGuardProgress] = useState(reducedMotion ? 1 : 0);
  const [guardActive, setGuardActive] = useState(true);

  useEffect(() => {
    const start = performance.now();
    mountedAtRef.current = start;
    setGuardActive(true);
    if (reducedMotion) {
      setGuardProgress(1);
      const timer = window.setTimeout(() => setGuardActive(false), RESULTS_KEYBOARD_GUARD_MS);
      return () => window.clearTimeout(timer);
    }
    let rafId = 0;
    const step = (now: number) => {
      const ratio = Math.max(0, Math.min(1, (now - start) / RESULTS_KEYBOARD_GUARD_MS));
      setGuardProgress(ratio);
      if (ratio < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setGuardActive(false);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [evidence.session.clientSessionId, reducedMotion]);

  useEffect(() => {
    const onResultKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (isResultsKeyboardGuardActive(mountedAtRef.current, performance.now())) {
        return;
      }

      const target = event.target;
      const isInteractiveTarget =
        target instanceof HTMLButtonElement ||
        target instanceof HTMLAnchorElement ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.tagName === 'SUMMARY');

      if (event.key === 'Enter' && !isInteractiveTarget && !retrying) {
        event.preventDefault();
        onRetry();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onExit();
      } else if ((event.key === 'l' || event.key === 'L') && !isInteractiveTarget) {
        event.preventDefault();
        navigate(keyTelemetry.learnHref);
      } else if ((event.key === 'r' || event.key === 'R') && !isInteractiveTarget) {
        event.preventDefault();
        setReplayOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onResultKeyDown);
    return () => window.removeEventListener('keydown', onResultKeyDown);
  }, [keyTelemetry.learnHref, navigate, onExit, onRetry, retrying]);

  const factors = evidence.scoreFactors ?? {
    base: evidence.score,
    comboMultiplier: 1,
    accuracyFactor: 1,
  };

  const peakCombo = evidence.peakCombo ?? canonical.peakCombo;
  const medianLockMs = evidence.medianTimeToLockMs ?? canonical.medianTimeToLockMs;
  const missedWords = (evidence.missedWords ?? []).slice(0, 10);

  return (
    <section className="arcade-result" aria-label="Arcade result">
      <p className="eyebrow">
        RUN COMPLETE · {evidence.runMode ? evidence.runMode.toUpperCase() : 'PRACTICE'}
      </p>
      <h2 ref={headingRef} tabIndex={-1}>
        {evidence.outcome.replace('canonical report', 'typing report')}
      </h2>

      {/* 1 & 2. Grade Badge + Score Factors + PB Delta */}
      <div className="arcade-result-hero">
        <div className="arcade-grade-card" data-grade={gradeEval.grade}>
          <span className="arcade-scope">GRADE</span>
          <strong className="arcade-grade-letter">{gradeEval.grade}</strong>
          <small>{gradeEval.formulaSummary}</small>
        </div>

        <div className="arcade-score-breakdown">
          <div className="arcade-score-header">
            <span>Game score</span>
            {pbDelta?.isNewPersonalBest && evidence.score > 0 && (
              <span className="arcade-pb-badge">✓ NEW PERSONAL BEST</span>
            )}
          </div>
          <strong>{evidence.score.toLocaleString()}</strong>
          <p className="arcade-score-factors">
            Base {factors.base.toLocaleString()} × Combo {factors.comboMultiplier.toFixed(2)}× ×
            Accuracy {factors.accuracyFactor.toFixed(2)}×
          </p>
          {pbDelta && (
            <p className="arcade-pb-delta">
              {pbDelta.isFirstRun
                ? evidence.score > 0
                  ? `Opening personal best recorded (${pbDelta.updatedBest.score.toLocaleString()} pts)`
                  : 'Complete a target word to record your opening personal best'
                : `PB delta: ${pbDelta.scoreDelta >= 0 ? `+${pbDelta.scoreDelta.toLocaleString()}` : `−${Math.abs(pbDelta.scoreDelta).toLocaleString()}`} pts · Best ${pbDelta.updatedBest.score.toLocaleString()}`}
            </p>
          )}
        </div>
      </div>

      {/* 3. Primary Canonical Metrics */}
      <dl className="arcade-metrics arcade-result-metrics">
        <div>
          <dt>Accuracy</dt>
          <dd>{accuracyText}</dd>
        </div>
        <div>
          <dt>Net WPM</dt>
          <dd>{formatWpmDisplay(canonical.netWpm, evidence.session.elapsedMs)}</dd>
        </div>
        <div>
          <dt>Raw WPM</dt>
          <dd>{formatWpmDisplay(canonical.rawWpm, evidence.session.elapsedMs)}</dd>
        </div>
        <div>
          <dt>Correct / all attempts</dt>
          <dd>
            {metrics.correctAttempts} / {metrics.insertionAttempts}
          </dd>
        </div>
        <div>
          <dt>Peak combo</dt>
          <dd>{peakCombo}</dd>
        </div>
        <div>
          <dt>Time-to-lock</dt>
          <dd>{medianLockMs !== null ? `${Math.round(medianLockMs)}ms` : '—'}</dd>
        </div>
      </dl>

      <p className="arcade-result-summary-line">
        Incorrect attempts: {metrics.incorrectAttempts}
        {evidence.gameId === 'word-invaders' ? ` · EMPs used: ${evidence.empsUsed ?? 0}` : ''} ·
        Deleted characters: {metrics.deletedUnits} · Consistency:{' '}
        {metrics.consistency !== null ? `${formatNum(metrics.consistency)}%` : '—'} · Pauses:{' '}
        {evidence.session.pauseIntervals.length}.
      </p>

      {/* 4. Weakest 5 Keys + Missed Words (<= 10) + Mini LiveKeyboard Heatmap */}
      <div className="arcade-learning-grid">
        <div className="arcade-learning-panel">
          <h3>Weakest keys ({keyTelemetry.weakestKeys.length})</h3>
          {keyTelemetry.weakestKeys.length === 0 ? (
            <p>No character attempts recorded in this run.</p>
          ) : (
            <ul className="arcade-weak-key-list">
              {keyTelemetry.weakestKeys.map((item) => (
                <li key={item.key}>
                  <kbd>{item.key}</kbd>
                  <span>{formatAccuracyDisplay(item.accuracy, { allCorrect: item.errors === 0 })}</span>
                  <span>
                    {item.errors} err / {item.attempts}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="arcade-learning-panel">
          <h3>Missed words ({missedWords.length})</h3>
          {missedWords.length === 0 ? (
            <p>Zero missed target words recorded.</p>
          ) : (
            <ul className="arcade-missed-word-list">
              {missedWords.map((word, idx) => (
                <li key={`${word}-${idx}`}>
                  <code>{word}</code>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {hasHeatmapData && (
        <div className="arcade-result-heatmap">
          <Suspense fallback={null}>
            <LazyLiveKeyboard
              layout={layout}
              language="en"
              input={IDLE_KEYBOARD_INPUT}
              heatmap={keyTelemetry.heatmap}
              visible={showHeatmap}
              fingerGuide={false}
              reducedMotion={reducedMotion}
              onVisibilityChange={setShowHeatmap}
            />
          </Suspense>
        </div>
      )}

      {/* Inline Replay Viewer (`R = Watch replay`) */}
      {replayOpen && <ArcadeInlineReplay evidence={evidence} />}

      {/* 5. Expandable "How was this measured?" Canonical Breakdown */}
      <details className="arcade-target-alternative arcade-evidence-details">
        <summary>How was this measured?</summary>
        <div className="arcade-canonical-breakdown">
          <dl className="arcade-canonical-rates">
            <div>
              <dt>TER (Total Error Rate)</dt>
              <dd>{canonical.TER.toFixed(2)}%</dd>
            </div>
            <div>
              <dt>CER (Corrected Error Rate)</dt>
              <dd>{canonical.CER.toFixed(2)}%</dd>
            </div>
            <div>
              <dt>UER (Uncorrected Error Rate)</dt>
              <dd>{canonical.UER.toFixed(2)}%</dd>
            </div>
            <div>
              <dt>KSPC (Keystrokes / Char)</dt>
              <dd>{canonical.KSPC !== null ? canonical.KSPC.toFixed(2) : '—'}</dd>
            </div>
          </dl>
          <p>
            Soukoreff &amp; MacKenzie partition: C = {canonical.C} · INF = {canonical.INF} · IF ={' '}
            {canonical.IF} · F = {canonical.F} (TER = CER + UER). Net WPM divides characters in
            completed words by 5 per active minute (reported at ≥2.0s active duration). Accuracy
            divides exact character keystrokes by all character keystrokes without rounding values
            below 100 up to 100%. EMPs and powerups award zero typing credit.
          </p>
          <p>
            Session {evidence.session.clientSessionId} · metrics {evidence.session.metricsVersion} ·{' '}
            {evidence.verification}. Saved locally on this device.
          </p>
        </div>
      </details>

      {/* 6. Keyboard-Reachable Actions with 400 ms Guard Progress Bar */}
      <div className="arcade-tools arcade-result-actions">
        <div className="arcade-result-primary-actions">
          <button
            type="button"
            className="forge-button arcade-retry-button"
            onClick={onRetry}
            disabled={retrying}
            data-guard-active={guardActive ? 'true' : 'false'}
          >
            {retrying ? 'Preparing…' : 'Play again'}
            <span className="arcade-kbd-hint" aria-hidden="true">
              [Enter]
            </span>
            <span
              className="arcade-retry-guard-bar"
              aria-hidden="true"
              style={{ transform: `scaleX(${guardProgress.toFixed(3)})` }}
            />
          </button>

          <Link className="forge-button-secondary" to={keyTelemetry.learnHref}>
            Practice these keys
            <span className="arcade-kbd-hint" aria-hidden="true">
              [L]
            </span>
          </Link>

          <button
            type="button"
            className="forge-button-secondary"
            aria-pressed={replayOpen}
            onClick={() => setReplayOpen((prev) => !prev)}
          >
            Watch replay
            <span className="arcade-kbd-hint" aria-hidden="true">
              [R]
            </span>
          </button>

          <button type="button" className="forge-button-secondary" onClick={onExit}>
            Choose another run
            <span className="arcade-kbd-hint" aria-hidden="true">
              [Esc]
            </span>
          </button>
        </div>

        <div className="arcade-result-utility-actions">
          <button
            type="button"
            className="forge-button-secondary"
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(evidence, null, 2)], { type: 'application/json' }),
              );
              const link = document.createElement('a');
              link.href = url;
              link.download = `sparowtype-${evidence.gameId}-local.json`;
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Download run data (JSON)
          </button>

          <button type="button" className="forge-button-secondary" onClick={onShare}>
            Share spoiler-free image
          </button>
        </div>
      </div>
    </section>
  );
}

function ArcadeInlineReplay({ evidence }: { readonly evidence: GameEvidence }) {
  const events = evidence.session.events;
  const totalMs = Math.max(1000, evidence.session.elapsedMs);
  const [cursorMs, setCursorMs] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 2>(1);

  useEffect(() => {
    if (!playing || events.length === 0) return;
    let last = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const dt = Math.max(0, Math.min(100, now - last)) * speed;
      last = now;
      setCursorMs((prev) => {
        const next = prev + dt;
        if (next >= totalMs) {
          setPlaying(false);
          return totalMs;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, speed, totalMs, events.length]);

  const reconstructed = useMemo(() => {
    let text = '';
    let keystrokes = 0;
    for (const ev of events) {
      if (ev.offsetMs > cursorMs) break;
      if (ev.type === 'reject') {
        keystrokes += 1;
        continue;
      }
      if (ev.type === 'submit') {
        if (text && !text.endsWith(' ')) text += ' ';
        continue;
      }
      const before = text.slice(0, ev.start);
      const after = text.slice(ev.end);
      text = before + (ev.text ?? '') + after;
      keystrokes += 1;
    }
    return { text: text.trim(), keystrokes };
  }, [events, cursorMs]);

  return (
    <div className="arcade-replay-viewer" role="region" aria-label="Keystroke replay">
      <div className="arcade-replay-head">
        <span className="arcade-scope">
          KEYSTROKE REPLAY · {(cursorMs / 1000).toFixed(1)}s / {(totalMs / 1000).toFixed(1)}s ·{' '}
          {reconstructed.keystrokes} events
        </span>
        <div className="arcade-replay-controls">
          <button
            type="button"
            className="forge-button-secondary"
            onClick={() => {
              if (cursorMs >= totalMs) setCursorMs(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? 'Pause replay' : cursorMs >= totalMs ? 'Replay from 0.0s' : 'Play replay'}
          </button>
          <button
            type="button"
            className="forge-button-secondary"
            onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
          >
            Speed {speed}×
          </button>
        </div>
      </div>
      <progress max={totalMs} value={cursorMs} aria-label="Replay timeline" />
      <pre className="arcade-replay-transcript">
        {reconstructed.text || 'Waiting for first recorded keystroke…'}
      </pre>
    </div>
  );
}

export type { SessionResult };
