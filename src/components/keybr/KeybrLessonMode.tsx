import { calmKeys } from "@/lib/calm-keys";
import { captureKeyDown, captureKeyUp, eventInstant, PendingKeyStamp } from "@/lib/key-timing-capture";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CompositionEvent,
  type FormEvent,
  type CSSProperties,
} from "react";
import {
  ArrowRight,
  Check,
  Pause,
  Play,
  RotateCcw,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { KeyboardAudio } from "@/lib/keyboard-audio";
import { useWordCorrection } from "@/hooks/useWordCorrection";
import { useLineAboveKeyboard } from "@/hooks/useLineAboveKeyboard";
import { CompositionEchoGuard } from "@/lib/composition-echo";
import { SessionController, splitPendingCluster, type SessionResult, type InputProvenance } from "@/lib/typing-core";
import { displayUnit, getContentPack } from "@/lib/content-packs";
import {
  summarizeLearningAttempts,
  generateKeybrLesson,
  getAllCharacterStats,
  getLearningSessions,
  hydrateLearningFromSessions,
  learningEvidenceFromResult,
  recordLearningSession,
  type LearningDimensions,
  type CharacterConfidence,
} from "@/lib/keybr-engine";
import { useAuth } from "@/hooks/useAuth";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useTestResults } from "@/hooks/useTestResults";
import { LetterProgressPanel } from "./LetterProgressPanel";
import { KeybrResults } from "./KeybrResults";
import { sessionRepository } from "@/services/session-repository";
import { TypingPassage } from "@/components/typing/TypingPassage";
import { TypingFeedback } from "@/components/typing/TypingFeedback";
import { ObservedLiveKeyboard } from "@/components/typing/ObservedLiveKeyboard";
import { keyboardAttempt } from "@/lib/live-keyboard";
import { learningCaretContentBox, learningCaretGeometry, learningCaretGeometryFromContentBox } from "@/lib/learning-caret-geometry";
import { TypingCaretWordCache, caretCacheWordRange, MAX_CACHED_FORWARD_GLYPHS, type CaretLayoutState, type MeasuredCaretWordSlot } from "@/components/typing/typing-caret-cache";

interface Props {
  focusKeys?: string[];
  sourceResultId?: string;
  retestTo?: string;
  language?: string;
  layout?: string;
}
type CorrectionPolicy = "stop" | "correct";
const format = (number: number | null) =>
  number === null ? "—" : Math.round(number).toString();

export function KeybrLessonMode({
  focusKeys,
  sourceResultId,
  retestTo,
  language,
  layout,
}: Props) {
  const { user } = useAuth();
  const owner = user?.id ?? "guest";
  const { preferences, updatePreferences } = usePreferences();
  const { saveSession, syncState, retrySync } = useTestResults();
  const pack = getContentPack(language ?? preferences.language);
  const selectedLayout =
    layout ?? (pack.script === "Latin" ? preferences.layout : "native");
  const [policy, setPolicy] = useState<CorrectionPolicy>("correct");
  const [review, setReview] = useState(false);
  const [method, setMethod] =
    useState<LearningDimensions["inputMethod"]>("keyboard");
  const [focused, setFocused] = useState(false);
  const [capsLock, setCapsLock] = useState<boolean | null>(null);
  const [selectedFocus, setSelectedFocus] = useState<string | null>(null);
  const dimensions = useMemo<LearningDimensions>(
    () => ({
      language: pack.id,
      layout: selectedLayout,
      domain: "prose",
      inputMethod: method,
    }),
    [pack.id, selectedLayout, method],
  );
  const options = useMemo(
    () => ({ owner, dimensions, targetWpm: preferences.targetWpm }),
    [owner, dimensions, preferences.targetWpm],
  );
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const composed = useRef(false);
  const compositionEcho = useRef(new CompositionEchoGuard());
  const pendingStamp = useRef(new PendingKeyStamp());
  const audio = useRef<KeyboardAudio | null>(null);
  const settled = useRef<string | null>(null);
  const [draft, setDraft] = useState("");
  // A letter still waiting for its vowel sign: kept in the draft, not scored yet.
  const pendingCluster = useRef("");
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const caretRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!preferences.sound) return;
    let active = true;
    void import("@/lib/keyboard-audio")
      .then(({ createKeyboardAudio }) => {
        if (active) audio.current = createKeyboardAudio();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      audio.current?.dispose();
      audio.current = null;
    };
  }, [preferences.sound]);
  const playSound = useCallback(() => {
    if (!preferences.sound || preferences.volume <= 0) return;
    const engine = audio.current;
    if (engine)
      void engine
        .unlock()
        .then(() => engine.play(preferences.soundPack, preferences.volume))
        .catch(() => undefined);
  }, [preferences.sound, preferences.soundPack, preferences.volume]);
  const createLesson = useCallback(
    (retryText?: { text: string; seed: string }) => {
      const lesson = generateKeybrLesson(25, {
        ...options,
        seed: retryText?.seed,
        review,
        focusLetters: selectedFocus ? [selectedFocus] : focusKeys,
        targeted: !!sourceResultId,
      });
      if (retryText) lesson.text = retryText.text;
      const controller = new SessionController(
        {
          clientSessionId: crypto.randomUUID(),
          mode: "learn",
          correctionPolicy: "correct-words-locked",
          initialTarget: lesson.text,
          rejectIncorrect: policy === "stop",
          ownerScope: owner,
          language: pack.id,
          script: pack.script,
          keyboardLayout: selectedLayout,
          inputMethod: method,
          contentRevision: lesson.contentRevision,
          generatorVersion: lesson.generatorVersion,
          seed: lesson.seed,
          repeatedContent: !!retryText,
          privacy: "public-corpus",
          settings: {
            correctionPolicy: policy,
            review,
            sourceResultId: sourceResultId ?? null,
            targetWpm: preferences.targetWpm,
          },
        },
        { now: () => performance.now(), wallNow: () => Date.now(), wallAt: (at: number) => Date.now() - Math.max(0, performance.now() - at) },
      );
      return {
        lesson,
        controller,
        dimensions,
        targetWpm: preferences.targetWpm,
        owner,
      };
    },
    [
      options,
      review,
      selectedFocus,
      focusKeys,
      policy,
      owner,
      pack.id,
      pack.script,
      selectedLayout,
      preferences.targetWpm,
      method,
      sourceResultId,
      dimensions,
    ],
  );
  const [session, setSession] = useState(createLesson);
  const previousFactory = useRef(createLesson);
  const [view, setView] = useState(() => session.controller.snapshot());
  const [finished, setFinished] = useState<{
    result: SessionResult;
    newlyUnlocked: string[];
    progress: CharacterConfidence[];
    perCharMetrics: Map<string, CharacterConfidence>;
  } | null>(null);
  const lessonFinished = finished !== null;
  const caretCache = useRef(new TypingCaretWordCache());
  const caretLayout = useRef<{ state: CaretLayoutState; controller: SessionController }>();
  const caretScrollTop = useRef<number | null>(null);
  const caretLifecycle = useRef({ controller: session.controller, focused, lessonFinished, status: view.status });
  const setKeyboardVisible = useCallback((showKeyboard: boolean) => updatePreferences({ showKeyboard }), [updatePreferences]);
  const setFingerGuideVisible = useCallback((showFingerGuide: boolean) => updatePreferences({ showFingerGuide }), [updatePreferences]);
  const selectFocusKey = useCallback((char: string) => setSelectedFocus(char), []);
  const caretPreferences = useRef({ fontSize: preferences.fontSize, style: preferences.caretStyle, direction: pack.direction });
  caretPreferences.current = { fontSize: preferences.fontSize, style: preferences.caretStyle, direction: pack.direction };
  const startLesson = useCallback(
    (retry = false) => {
      const next = createLesson(
        retry
          ? { text: session.lesson.text, seed: session.lesson.seed }
          : undefined,
      );
      settled.current = null;
      composed.current = false;
      compositionEcho.current.reset();
      pendingCluster.current = "";
      setDraft("");
      setError(null);
      setFinished(null);
      setSession(next);
      setView(next.controller.snapshot());
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [createLesson, session.lesson.text, session.lesson.seed],
  );

  // Changing a model dimension starts a separate session; data never crosses owner/layout/input method.
  useLayoutEffect(() => {
    if (previousFactory.current === createLesson) return;
    previousFactory.current = createLesson;
    const next = createLesson();
    settled.current = null;
    composed.current = false;
    compositionEcho.current.reset();
    pendingCluster.current = "";
    setDraft("");
    setError(null);
    setFinished(null);
    setSession(next);
    setView(next.controller.snapshot());
  }, [createLesson]);
  // Presentation refreshes only while running; core timing always uses performance.now().
  useEffect(() => {
    if (view.status !== "running") return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      const next = session.controller.tick();
      setView(next);
      if (next.status === "running") timer = setTimeout(refresh, 100);
    };
    timer = setTimeout(refresh, 100);
    return () => clearTimeout(timer);
  }, [session.controller, view.status]);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const blockTransfer = (event: InputEvent) => {
      if (!["insertFromPaste", "insertFromDrop"].includes(event.inputType))
        return;
      event.preventDefault();
      setError("Paste is disabled during typing practice.");
    };
    input.addEventListener("beforeinput", blockTransfer);
    return () => input.removeEventListener("beforeinput", blockTransfer);
  }, [session.controller, finished]);
  useEffect(() => {
    if (matchMedia("(pointer: fine)").matches)
      inputRef.current?.focus({ preventScroll: true });
  }, [session.controller]);
  useEffect(() => {
    document.documentElement.classList.toggle(
      "forge-focused",
      focused && view.status === "running",
    );
    return () => document.documentElement.classList.remove("forge-focused");
  }, [focused, view.status]);
  useLayoutEffect(() => {
    if (view.status !== "paused") return;
    resumeRef.current?.focus({ preventScroll: true });
    stageRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [view.status]);
  const measureCaret = useCallback(() => {
    const container = stageRef.current, layout = caretLayout.current;
    const caret = caretRef.current;
    if (!caret) return;
    if (!container || !layout) {
      caret.style.setProperty("--learn-caret-visible", "hidden");
      return;
    }
    const state = { ...layout.state, composing: composed.current };
    const allowed = !layout.controller.lastInputAttempts.some(attempt => !attempt.correct || attempt.provenance !== "keyboard");
    if (!allowed) caretCache.current.invalidate();
    const cached = allowed ? caretCache.current.read(state) : null;
    let next = cached ? learningCaretGeometryFromContentBox(cached.anchor, caretPreferences.current) : null;
    if (!next) {
      const text = container.querySelector(".learn-stream-text");
      const marker = text?.querySelector<HTMLElement>('[data-current="true"]');
      if (!marker) { caret.style.setProperty("--learn-caret-visible", "hidden"); return; }
      // Keep Learn's existing union bounds, including its exact native fallback
      // for RTL, composition, mistakes and zero-width whitespace.
      const boundary = container.getBoundingClientRect(), markerBounds = marker.getBoundingClientRect();
      const scrollTop = container.scrollTop, scrollLeft = container.scrollLeft;
      next = learningCaretGeometry({ boundary, marker: markerBounds, scrollTop, scrollLeft, ...caretPreferences.current });
      if (text && allowed && caretCache.current.canCache(state)) {
        const slots: MeasuredCaretWordSlot[] = [];
        for (const node of text.querySelectorAll<HTMLElement>("[data-slot-index]")) {
          const index = Number(node.dataset.slotIndex);
          if (index < state.cursor) continue;
          if (slots.length >= MAX_CACHED_FORWARD_GLYPHS) break;
          const expected = state.targetText[index];
          if (index !== state.cursor + slots.length || node.dataset.expected !== expected ||
            !["correct", "untyped"].includes(node.dataset.status) ||
            (expected !== " " && !caretCacheWordRange(state.targetText, index))) break;
          const bounds = node === marker ? markerBounds : node.getBoundingClientRect();
          const anchor = learningCaretContentBox({ boundary, marker: bounds, scrollTop, scrollLeft });
          if (!anchor) break;
          slots.push({ index, expected, anchor });
        }
        caretCache.current.storeForward(state, slots, caretPreferences.current.fontSize * 1.85);
      }
    }
    if (!next) {
      caret.style.setProperty("--learn-caret-visible", "hidden");
      return;
    }
    caret.style.setProperty("--learn-caret-x", `${next.x}px`);
    caret.style.setProperty("--learn-caret-y", `${next.y}px`);
    caret.style.setProperty("--learn-caret-width", `${next.width}px`);
    caret.style.setProperty("--learn-caret-height", `${next.height}px`);
    caret.style.setProperty("--learn-caret-visible", "visible");
    if (caretScrollTop.current !== next.scrollTop) {
      container.scrollTop = next.scrollTop;
      caretScrollTop.current = next.scrollTop;
    }
  }, []);
  useLayoutEffect(() => {
    const previous = caretLifecycle.current;
    if (previous.controller !== session.controller || previous.focused !== focused ||
      previous.lessonFinished !== lessonFinished || previous.status !== view.status) {
      caretCache.current.invalidate(); caretScrollTop.current = null;
    }
    caretLifecycle.current = { controller: session.controller, focused, lessonFinished, status: view.status };
    caretLayout.current = { controller: session.controller, state: {
      targetText: view.targetText, finalText: view.finalText, cursor: view.cursor,
      fontSize: preferences.fontSize, fontKey: `${pack.id}:${pack.font}`, scoringPolicy: "prose",
      rtl: pack.direction === "rtl", composing: composed.current,
    } };
    measureCaret();
  }, [
    measureCaret,
    view.cursor,
    view.finalText,
    view.targetText,
    view.status,
    session.controller,
    preferences.fontSize,
    preferences.caretStyle,
    pack.direction,
    pack.id,
    pack.font,
    focused,
    lessonFinished,
  ]);
  const currentLine = useCallback(() => {
    const style = caretRef.current?.style;
    const top = parseFloat(style?.getPropertyValue("--learn-caret-y") ?? "") - (stageRef.current?.scrollTop ?? 0);
    const height = parseFloat(style?.getPropertyValue("--learn-caret-height") ?? "");
    return Number.isFinite(top + height)
      ? { top: Math.max(0, top + height - preferences.fontSize * 1.5), bottom: top + height + preferences.fontSize / 2 }
      : null;
  }, [preferences.fontSize]);
  useLineAboveKeyboard(stageRef, inputRef, currentLine, focused, view.cursor);
  useLayoutEffect(() => {
    const container = stageRef.current;
    const text = container?.querySelector(".learn-stream-text");
    if (!container || !text) return;
    let active = true;
    const invalidate = () => { caretCache.current.invalidate(); caretScrollTop.current = null; };
    const measure = () => {
      if (active) { invalidate(); measureCaret(); }
    };
    // A keystroke measures the committed marker above. Observe each real lesson
    // stage once, keeping font/resize ownership stable while its text changes.
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(text);
    const styles = new MutationObserver(measure);
    styles.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class", "data-theme"] });
    const scroll = (event: Event) => {
      if (event.target === container) {
        if (container.scrollTop !== caretScrollTop.current) caretScrollTop.current = null;
      } else if (event.target === document || event.target instanceof Element && event.target.contains(container)) invalidate();
    };
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    document.fonts.addEventListener("loadingdone", measure);
    document.fonts.addEventListener("loadingerror", measure);
    void document.fonts.ready.then(measure);
    return () => {
      active = false;
      observer.disconnect();
      styles.disconnect();
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      document.fonts.removeEventListener("loadingdone", measure);
      document.fonts.removeEventListener("loadingerror", measure);
      invalidate();
    };
  }, [measureCaret, session.controller, lessonFinished]);
  useEffect(
    () =>
      sessionRepository.subscribe((event) => {
        if (event.ownerId === owner && event.type !== "save")
          setRevision((value) => value + 1);
      }),
    [owner],
  );
  useEffect(() => {
    let active = true;
    void hydrateLearningFromSessions(owner).then(() => {
      if (active) setRevision((value) => value + 1);
    });
    const changed = () => setRevision((value) => value + 1);
    window.addEventListener("typingforge:learning-updated", changed);
    return () => {
      active = false;
      window.removeEventListener("typingforge:learning-updated", changed);
    };
  }, [owner]);

  const settle = useCallback(
    (result: SessionResult) => {
      if (settled.current === result.clientSessionId) return;
      settled.current = result.clientSessionId;
      const evidence = learningEvidenceFromResult(result);
      const progress = recordLearningSession(evidence, session.owner);
      if (!progress.persisted)
        setError(
          "Learning progress could not be stored. Keep this tab open and free browser storage before the next lesson.",
        );
      calmKeys();
      setFinished({
        result,
        newlyUnlocked: progress.newlyUnlocked,
        progress: progress.updatedChars,
        perCharMetrics: summarizeLearningAttempts(
          evidence.attempts,
          session.targetWpm,
          evidence.dimensions,
        ),
      });
      setView(result);
      setRevision((value) => value + 1);
      void saveSession(result).catch((reason) =>
        setError(
          reason instanceof Error
            ? reason.message
            : "This result could not be saved.",
        ),
      );
    },
    [session, saveSession],
  );

  const commit = useCallback(
    (text: string, provenance: InputProvenance = "keyboard", stamp?: number | null) => {
      if (
        !text ||
        session.controller.result ||
        session.controller.status === "paused"
      )
        return;
      playSound();
      const next = session.controller.input({
        type: provenance === "composition" ? "composition" : "insert",
        text,
        provenance,
        ...(provenance === "composition" ? { compositionId: crypto.randomUUID() } : {}),
      }, provenance === "composition" ? undefined : eventInstant(session.controller, stamp));
      setView(next);
      setError(null);
      if (session.controller.result) settle(session.controller.result);
    },
    [session, settle, playSound],
  );
  /** Score `text`, but keep a last letter that is still being built as the draft. */
  const commitComplete = useCallback(
    (text: string, provenance?: InputProvenance, stamp?: number | null) => {
      const { controller } = session;
      const { pending } = splitPendingCluster(
        controller.currentText + text,
        session.lesson.text,
        controller.configuration.scoringPolicy,
      );
      const complete = text.normalize("NFC");
      const held = pending && complete.endsWith(pending) ? pending : "";
      const scored = held ? complete.slice(0, -held.length) : text;
      if (held && !scored) playSound();
      pendingCluster.current = held;
      commit(scored, provenance, stamp);
      if (controller.result) pendingCluster.current = "";
      setDraft(pendingCluster.current);
    },
    [session, commit, playSound],
  );
  /** End now. A letter still waiting for its vowel sign is scored as it stands. */
  const finishNow = () => {
    const { controller } = session;
    if (pendingCluster.current && !composed.current) {
      const text = pendingCluster.current;
      pendingCluster.current = "";
      setDraft("");
      if (controller.status === "paused") controller.resume();
      commit(text);
    }
    settle(controller.finish("manual"));
  };
  const wordCorrection = useWordCorrection({
    controller: session.controller,
    pending: pendingCluster,
    onPendingDiscarded: () => setDraft(""),
    inputRef,
    composing: composed,
    draft: true,
    deletionDisabledNotice: policy === "stop"
      ? "Stop-on-error keeps the cursor on the expected key. Type that key to continue."
      : undefined,
    onSnapshot: (next) => {
      compositionEcho.current.reset();
      pendingCluster.current = "";
      setView(next);
      setDraft("");
    },
    onNotice: (notice) => setError(notice || null),
  });
  const { ignoreEmptySpace } = wordCorrection;
  const commitDraft = useCallback((text: string, inputType: string, inputStamp?: number) => {
    const stamp = pendingStamp.current.take(inputStamp);
    if (compositionEcho.current.consume(text, inputType)) {
      setDraft(pendingCluster.current);
      return;
    }
    if (ignoreEmptySpace(text)) setDraft("");
    else commitComplete(text, inputType === "insertReplacementText" ? "autocorrect" : "keyboard", stamp);
  }, [commitComplete, ignoreEmptySpace]);
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const beforeInput = (event: InputEvent) => {
      // Learn consumes an empty native draft. A trusted, cancelable insertion
      // can use that same commit path without laying out and then clearing a
      // temporary native character. IME, replacements and input-only keyboards
      // retain their existing native editing path.
      if (!event.isTrusted || !event.cancelable || event.defaultPrevented ||
        event.inputType !== "insertText" || typeof event.data !== "string" ||
        !event.data || /[\r\n]/u.test(event.data) || event.isComposing ||
        composed.current || input.value !== "") return;
      const status = session.controller.status;
      if (status !== "ready" && status !== "running") return;
      event.preventDefault();
      commitDraft(event.data, event.inputType, event.timeStamp);
    };
    // Word correction owns deletion and empty-space rejection first. Reversing
    // this listener order would inspect an accepted Space after it was committed.
    input.addEventListener("beforeinput", beforeInput);
    return () => input.removeEventListener("beforeinput", beforeInput);
  }, [commitDraft, session.controller, finished]);
  const handleInput = (event: FormEvent<HTMLTextAreaElement>) => {
    const native = event.nativeEvent as InputEvent;
    if (["deleteCompositionText", "deleteByComposition"].includes(native.inputType)) {
      setDraft(composed.current || native.isComposing ? event.currentTarget.value : "");
      return;
    }
    if (wordCorrection.handleInputDeletion(native.inputType || "", native.isComposing)) {
      compositionEcho.current.reset();
      event.currentTarget.value = "";
      setDraft("");
      return;
    }
    if (
      ["insertFromPaste", "insertFromDrop"].includes(
        (event.nativeEvent as InputEvent).inputType,
      )
    ) {
      compositionEcho.current.reset();
      event.currentTarget.value = "";
      setDraft("");
      setError("Paste is disabled during typing practice.");
      return;
    }
    const text = event.currentTarget.value;
    if (composed.current || (event.nativeEvent as InputEvent).isComposing) {
      setDraft(text);
      return;
    }
    commitDraft(text, native.inputType || "", native.timeStamp);
  };
  const handleCompositionEnd = (
    event: CompositionEvent<HTMLTextAreaElement>,
  ) => {
    composed.current = false;
    const text = event.data || event.currentTarget.value;
    // The echo carries the whole field: a letter waiting for its vowel sign plus the sign.
    compositionEcho.current.remember(event.currentTarget.value || text);
    commitComplete(event.data ? pendingCluster.current + text : text, "composition");
  };
  const stats = useMemo(() => {
    void revision;
    return getAllCharacterStats(options);
  }, [options, revision]);
  const focus = stats.find(
    (stat) => stat.char === session.lesson.focusLetters[0],
  );
  const today = new Date().toDateString();
  const practicedMs = useMemo(() => {
    void revision;
    return getLearningSessions({ owner })
      .filter((item) => new Date(item.completedAt).toDateString() === today)
      .reduce((total, item) => total + item.elapsedMs, 0);
  }, [owner, today, revision]);
  const goalMs = preferences.dailyGoalMinutes * 60_000;
  const masteredCount = stats.filter((stat) => stat.mastered).length;
  const keyboardSequence = view.events.at(-1)?.sequence ?? -1;
  const lastKeyboardAttempt = useMemo(() => {
    void keyboardSequence;
    return keyboardAttempt(session.controller.lastInputAttempts);
  }, [session.controller, keyboardSequence]);
  const knownKeyboardKeys = useMemo(() => stats.filter(stat => stat.isUnlocked).map(stat => stat.char), [stats]);
  const masteredKeyboardKeys = useMemo(() => stats.filter(stat => stat.mastered).map(stat => stat.char), [stats]);
  const focusedPractice = preferences.focusMode && view.status === "running";
  const passageMarker = useMemo(() => <span className="learn-caret-marker" />, []);
  const pacePosition = Math.floor((view.elapsedMs * preferences.targetWpm * 5) / 60000);
  const paceMarker = useCallback((slot: SessionResult["characters"][number]) =>
    view.status === "running" && slot.index === pacePosition
      ? <span className="pointer-events-none absolute inset-0 border-b border-dashed border-muted-foreground" /> : null,
  [view.status, pacePosition]);
  // Revision intentionally refreshes session-derived data after completion/deletion.
  const goal = (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex justify-between text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <Timer className="size-4" />
          Today’s practice
        </span>
        <span className="font-mono">
          {(practicedMs / 60000).toFixed(1)} / {preferences.dailyGoalMinutes}{" "}
          min
        </span>
      </div>
      <progress
        className="mt-3 h-2 w-full accent-primary"
        aria-label="Daily practice goal"
        max={goalMs}
        value={Math.min(goalMs, practicedMs)}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Completed lessons and partial practice, using active time.
      </p>
    </div>
  );

  if (finished)
    return (
      <div className="space-y-6">
        <KeybrResults
          {...finished}
          onRestart={() => startLesson()}
          onRetry={() => startLesson(true)}
          retestTo={retestTo}
          sourceResultId={sourceResultId}
          saveStatus={syncState}
          onRetrySave={() => void retrySync()}
        />
        {error && (
          <p role="status" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {goal}
        <LetterProgressPanel {...options} characterStats={stats} />
      </div>
    );

  return (
    <div className="learn-session w-full">
      <section className="min-w-0" aria-label="Adaptive typing lesson">
        <div className="learn-indicators">
          <div className="learn-focus-indicator">
            <span className="learn-indicator-label">
              {review
                ? "Mixed review"
                : sourceResultId
                  ? "Targeted practice"
                  : "Adaptive lesson"}
            </span>
            <h2>
              {review ? (
                "Review available keys"
              ) : (
                <>
                  Focus on{" "}
                  <span className="font-mono text-primary">
                    {displayUnit(session.lesson.focusLetters[0] ?? "")}
                  </span>
                </>
              )}
            </h2>
          </div>
          <div>
            <span className="learn-indicator-label">Available keys</span>
            <p className="font-mono">
              {session.lesson.availableLetters.map(displayUnit).join(" ")}
            </p>
          </div>
          {preferences.liveStats && (
            <>
              <div>
                <span className="learn-indicator-label">WPM</span>
                <p className="font-mono text-primary">
                  {format(view.metrics.wpm)}
                </p>
              </div>
              <div>
                <span className="learn-indicator-label">Accuracy</span>
                <p className="font-mono">
                  {format(view.metrics.inputAccuracy)}
                  {view.metrics.inputAccuracy !== null ? "%" : ""}
                </p>
              </div>
              <div className="learn-time-indicator">
                <span className="learn-indicator-label">Time</span>
                <p className="font-mono">
                  {(view.elapsedMs / 1000).toFixed(1)}s
                </p>
              </div>
            </>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="learn-new-lesson"
            onClick={() => startLesson()}
            aria-label="New lesson"
            title="Start a new lesson"
          >
            <RotateCcw className="size-4" />
            <span className="sm:hidden">New lesson</span>
          </Button>
        </div>
        <progress
          className="learn-lesson-progress"
          aria-label="Lesson progress"
          max={Math.max(1, view.characters.length)}
          value={view.cursor}
        />
        <div
          className="learn-stream-wrap"
          style={
            {
              "--learn-font-size": `${preferences.fontSize}px`,
            } as CSSProperties
          }
        >
          <div
            ref={stageRef}
            className={cn(
              "learn-stream relative outline-none",
              !focused && view.status !== "paused" && "learn-stream-unfocused",
            )}
            onClick={() => inputRef.current?.focus()}
          >
            {focused && (
              <span
                ref={caretRef}
                aria-hidden="true"
                className={cn(
                  "learn-caret pointer-events-none absolute left-0 top-0 motion-reduce:!transition-none",
                  preferences.caretStyle === "outline"
                    ? "caret-outline"
                    : "bg-primary",
                  preferences.caretStyle === "block" && "rounded-sm opacity-25",
                )}
                style={{
                  width: "var(--learn-caret-width, 2px)",
                  height: "var(--learn-caret-height, 0px)",
                  visibility: "var(--learn-caret-visible, hidden)" as CSSProperties["visibility"],
                  transform: "translate3d(var(--learn-caret-x, 0px), var(--learn-caret-y, 0px), 0)",
                  transition:
                    preferences.smoothCaret && !preferences.reducedMotion
                      ? "transform 85ms linear"
                      : "none",
                }}
              />
            )}
            <div
              aria-hidden="true"
              lang={pack.id}
              dir={pack.direction}
              className="learn-stream-text pointer-events-none whitespace-pre-wrap break-words font-mono leading-[1.85]"
              style={{ fontFamily: pack.font, fontSize: preferences.fontSize }}
            >
              <TypingPassage
                slots={view.characters}
                cursor={view.cursor}
                marker={passageMarker}
                renderBefore={preferences.paceCaret ? paceMarker : undefined}
              />
            </div>
          </div>
          <textarea
            ref={inputRef}
            aria-label="Type the practice text"
            aria-describedby="lesson-instructions lesson-feedback lesson-passage"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={draft}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              compositionEcho.current.reset();
              pendingStamp.current.clear();
              setFocused(false);
              setCapsLock(null);
            }}
            onChange={handleInput}
            onCompositionStart={() => {
              compositionEcho.current.reset();
              caretCache.current.invalidate();
              composed.current = true;
            }}
            onCompositionEnd={handleCompositionEnd}
            onPaste={(event) => {
              compositionEcho.current.reset();
              event.preventDefault();
              setError("Paste is disabled during typing practice.");
            }}
            onDrop={(event) => {
              compositionEcho.current.reset();
              event.preventDefault();
              setError("Paste is disabled during typing practice.");
            }}
            onKeyDown={(event) => {
              setCapsLock(event.getModifierState("CapsLock"));
              const keyEvent = { code: event.code, key: event.key, timeStamp: event.timeStamp, repeat: event.repeat, isComposing: composed.current || event.nativeEvent.isComposing || event.keyCode === 229 };
              captureKeyDown(session.controller, keyEvent);
              pendingStamp.current.remember(keyEvent);
              if (
                composed.current ||
                event.nativeEvent.isComposing ||
                event.keyCode === 229
              )
                return;
              // A fresh non-IME key is an independent action even when it types
              // the same letter immediately after the previous composition.
              compositionEcho.current.reset();
              if (event.key === "Escape") {
                event.preventDefault();
                inputRef.current?.blur();
              }
              wordCorrection.handleKeyDown(event);
            }}
            onKeyUp={(event) => {
              setCapsLock(event.getModifierState("CapsLock"));
              captureKeyUp(session.controller, event);
            }}
            className="learn-input absolute left-0 top-0 z-10 h-full w-full resize-none opacity-0"
          />
          {view.status === "paused" && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-background/95">
              <Button
                ref={resumeRef}
                onClick={() => {
                  setView(session.controller.resume());
                  inputRef.current?.focus();
                }}
              >
                <Play className="mr-2 size-4" />
                Resume practice
              </Button>
            </div>
          )}
          {!focused && view.status !== "paused" && (
            <p className="learn-focus-message pointer-events-none">
              Click the text or Tab to focus
            </p>
          )}
        </div>
        <div id="lesson-feedback">
          <TypingFeedback
            snapshot={view}
            controller={session.controller}
            rejectIncorrect={policy === "stop"}
          />
        </div>
        {capsLock && (
          <p
            role="status"
            aria-live="polite"
            data-testid="lesson-input-notice"
            className="text-xs text-muted-foreground"
          >
            Caps Lock is on.
          </p>
        )}
        <ObservedLiveKeyboard
          adaptive
          inputRef={inputRef}
          sessionKey={session.controller}
          observe={preferences.showKeyboard && !lessonFinished && view.status !== "paused" && view.status !== "finished"}
          language={pack.id}
          layout={selectedLayout}
          expectedCharacter={view.characters[view.cursor]?.expected}
          lastAttempt={lastKeyboardAttempt}
          lessonKeys={knownKeyboardKeys}
          masteredKeys={masteredKeyboardKeys}
          visible={preferences.showKeyboard}
          fingerGuide={preferences.showFingerGuide}
          reducedMotion={preferences.reducedMotion}
          onVisibilityChange={setKeyboardVisible}
          onFingerGuideChange={setFingerGuideVisible}
        />
        <p id="lesson-instructions" className="sr-only">
          Click the lesson and start typing.{" "}
          {policy === "stop"
            ? "Stop on error is enabled: your pressed key appears below and your cursor waits for the expected key."
            : "Your actual input stays visible, including mistakes. Correct words lock after Space; Backspace can reopen a previous incorrect word. Original mistakes remain in attempt accuracy."}{" "}
          Escape releases focus. Tab moves to the next control.
        </p>
        <p
          id="lesson-passage"
          className="sr-only"
          lang={pack.id}
          dir={pack.direction}
        >
          {session.lesson.text}
        </p>
        {error && (
          <p role="status" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="learn-controls flex flex-wrap items-center justify-center gap-x-5 gap-y-3">
          <label className="learn-control">
            <span>Correction policy</span>
            <select
              aria-label="Correction policy"
              value={policy}
              onChange={(event) =>
                setPolicy(event.target.value as CorrectionPolicy)
              }
            >
              <option value="correct">Allow corrections</option>
              <option value="stop">Stop on error</option>
            </select>
          </label>
          <label className="learn-control">
            <span>Input method</span>
            <select
              aria-label="Input method"
              value={method}
              onChange={(event) =>
                setMethod(
                  event.target.value as LearningDimensions["inputMethod"],
                )
              }
            >
              <option value="keyboard">Physical keyboard</option>
              <option value="composition">Composition / IME</option>
              <option value="virtual">On-screen keyboard</option>
            </select>
          </label>
          <label className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={review}
              onChange={(event) => setReview(event.target.checked)}
              className="accent-primary"
            />
            Mixed review
          </label>
          {view.status === "running" && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setView(session.controller.pause())}
            >
              <Pause className="mr-2 size-4" />
              Pause
            </Button>
          )}
          {(view.status === "running" || view.status === "paused") && (
            <Button
              variant="ghost"
              size="sm"
              onClick={finishNow}
            >
              Finish practice
              <ArrowRight className="ml-2 size-4" />
            </Button>
          )}
        </div>
        {method === "composition" && (
          <p className="text-xs text-muted-foreground">
            Composition accuracy is measured by committed graphemes. A
            simultaneous commit cannot establish individual-key speed or initial
            mastery.
          </p>
        )}
        {preferences.paceCaret && (
          <p className="text-xs text-muted-foreground">
            Dashed pace caret: your custom target of {preferences.targetWpm}{" "}
            WPM.
          </p>
        )}
        <p className="learn-shortcuts">
          <kbd>esc</kbd> release focus<span>·</span>
          <kbd>tab</kbd> next control<span>·</span>Correct words lock · previous mistakes can be reopened
        </p>
      </section>
      {!focusedPractice && (
        <details className="learn-evidence">
          <summary>
            Learning progress &amp; evidence
            <span>
              {masteredCount} / {stats.length} mastered · target{" "}
              {preferences.targetWpm} WPM
            </span>
          </summary>
          <div className="learn-evidence-content">
            <div className="learn-evidence-overview">
              <div>
                <p className="text-xs uppercase tracking-widest text-muted-foreground">
                  Learning checkpoint
                </p>
                <p className="mt-3 text-sm text-muted-foreground">
                  Mastery needs 20 attributable recent attempts, 97% accuracy,
                  target key speed, two lessons, and two qualifying checkpoints.
                </p>
                {session.lesson.phoneticWordCount > 0 && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    {session.lesson.naturalWordCount} natural words ·{" "}
                    {session.lesson.phoneticWordCount} generated sound patterns,
                    constrained to your available letters.
                  </p>
                )}
              </div>
              {focus && (
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between gap-5">
                    <dt className="text-muted-foreground">
                      {displayUnit(focus.char)} · Recent key speed
                    </dt>
                    <dd>
                      {focus.qualifiedLatencySamples
                        ? `${Math.round(focus.wpm)} WPM`
                        : "No timing yet"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-5">
                    <dt className="text-muted-foreground">Recent accuracy</dt>
                    <dd>
                      {focus.recentAttempts
                        ? `${focus.accuracy.toFixed(1)}%`
                        : "No attempts yet"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-5">
                    <dt className="text-muted-foreground">Evidence</dt>
                    <dd>{focus.attributableAttempts ?? 0} / 20</dd>
                  </div>
                  <div className="flex justify-between gap-5">
                    <dt className="text-muted-foreground">Checkpoints</dt>
                    <dd>{focus.masteryCheckpoints ?? 0} / 2</dd>
                  </div>
                </dl>
              )}
              {goal}
            </div>
            <LetterProgressPanel
              {...options}
              characterStats={stats}
              onSelectKey={selectFocusKey}
              selectedKey={selectedFocus ?? undefined}
            />
            <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
              <Check className="size-4 shrink-0" />
              Logical-key practice is separated by language, layout, and input
              method. Key speed is a latency estimate; test WPM includes all
              active time.
            </p>
          </div>
        </details>
      )}
    </div>
  );
}
