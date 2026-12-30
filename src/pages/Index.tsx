import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { lazy } from "@/common/part";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { PageGuide } from "@/components/layout/PageGuide";
import { prepareSessionResults, ResultsLoader } from "@/components/typing/ResultsLoader";
import { TestSettings } from "@/components/typing/TestSettings";
import { TypingArea } from "@/components/typing/TypingArea";
import { SEO_ROUTE_DATA } from "@/lib/seo";
import { sessionRepository } from "@/services/session-repository";
import { useTestStore } from "@/stores/test-store";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useAuth } from "@/hooks/useAuth";
import { useTestResults } from "@/hooks/useTestResults";
import {
  CONTENT_PACKS,
  getContentPack,
} from "@/lib/content-packs";
import { getRandomCodeSnippet } from "@/lib/content-library";
import { getRandomQuote } from "@/lib/quotes";
import { CLASSIC_CONTENT_VERSION, HARD_CONTENT_VERSION, loadHardWords, generateConfiguredWords, sanitizeCustomPassage, typeablePunctuation } from '@/lib/content-policy';
import { useStartAtTop } from '@/hooks/useStartAtTop';
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";
import type {
  SessionConfig,
  SessionResult,
  SessionSnapshot,
} from "@/lib/typing-core";
// Opened only for custom practice, so the first page stays small.
const PracticePackPicker = lazy(() => import("@/components/typing/PracticePackPicker"));
/** Id of the built-in language that provides the font and direction, if there is one. */
const builtInLanguage = (tag: string | null) =>
  tag && (CONTENT_PACKS.find((item) => item.id === tag) ?? CONTENT_PACKS.find((item) => item.id === tag.split("-")[0]))?.id;
export default function Index() {
  const [params, setParams] = useSearchParams();
  const { settings, resetTest } = useTestStore(),
    { preferences: p } = usePreferences(),
    { user } = useAuth(),
    navigate = useNavigate();
  const { pathname } = useLocation();
  const { saveSession, syncState, retrySync, enableCloudStorage } =
    useTestResults();
  const [nonce, setNonce] = useState(0),
    [result, setResult] = useState<SessionResult | null>(null),
    [custom, setCustom] = useState(""),
    [customReady, setCustomReady] = useState(false),
    [plainSigns, setPlainSigns] = useState(false),
    // Language tag of the practice pack the custom passage came from.
    [packLanguage, setPackLanguage] = useState<string | null>(null),
    [repeat, setRepeat] = useState<string | null>(null),
    [error, setError] = useState("");
  const saved = useRef(new Set<string>()),
    appendCounter = useRef(0);
  useEffect(() => sessionRepository.subscribe(event => {
    if (event.type !== 'remove' || event.ownerId !== (user?.id ?? 'guest') || event.sessionId !== result?.clientSessionId) return;
    setResult(null); setCustom(''); setPackLanguage(null); setCustomReady(false); setRepeat(null); setNonce(value => value + 1);
    setError('This session was deleted from your workspace. Start a fresh practice.');
  }), [user?.id, result?.clientSessionId]);
  const [retestConfiguration, setRetestConfiguration] =
    useState<SessionConfig | null>(null);
  const retestId = params.get("retest");
  useEffect(() => {
    let active = true;
    if (!retestId) {
      setRetestConfiguration(null);
      return;
    }
    void sessionRepository.get(user?.id || "guest", retestId).then(async (record) => {
      const source = record?.candidate as SessionResult | undefined;
      // A timed retest can run past its saved passage and then needs more hard words.
      if (source?.configuration?.contentRevision === HARD_CONTENT_VERSION) await loadHardWords();
      if (!active) return;
      if (
        !source?.configuration ||
        source.configuration.mode === "race" ||
        source.configuration.mode === "learn" ||
        source.configuration.scoringPolicy === "free"
      ) {
        setError(
          "This original passage is unavailable for a matched retest. Start a fresh test.",
        );
        return;
      }
      setRetestConfiguration({
        ...source.configuration,
        clientSessionId: crypto.randomUUID(),
        initialTarget: source.targetText,
        challengeId: undefined,
        startImmediately: false,
        repeatedContent: true,
        paused: false,
        settings: {
          ...source.configuration.settings,
          sourceResultId: source.clientSessionId,
        },
      });
      setCustomReady(true);
    }).catch(() => {
      if (active) setError("This passage could not be loaded. Check your connection and try again.");
    });
    return () => {
      active = false;
    };
  }, [retestId, user?.id]);
  const configuration = useMemo<SessionConfig>(() => {
    if (retestConfiguration) return retestConfiguration;
    const seed = crypto.randomUUID(),
      mode = settings.mode === "keybr" ? "time" : settings.mode,
      pack = getContentPack(mode === "quote" || mode === "code" ? "en" : mode === "custom" && builtInLanguage(packLanguage) || p.language);
    const generatedWords = ["time", "words", "zen"].includes(mode) &&
      !(mode === "zen" && settings.zenStyle === "free");
    const words = (count: number) =>
      generateConfiguredWords(p.language, count, seed, { classic: settings.wordPool === 'classic200', hard: settings.wordPool === 'hard', numbers: settings.numbers, punctuation: settings.punctuation });
    const passage = mode === "quote" ? getRandomQuote(seed, settings.quoteLength) : null,
      snippet =
        mode === "code" ? getRandomCodeSnippet(settings.codeLanguage) : null;
    const initialTarget =
      repeat ??
      (mode === "custom"
        ? custom.trim()
        : mode === "zen" && settings.zenStyle === "free"
          ? ""
          : passage
            ? passage.text
            : snippet
              ? snippet.content
              : words(mode === "words" ? settings.wordCount : 120));
    return {
      clientSessionId: seed,
      ownerScope: user?.id || "guest",
      mode,
      correctionPolicy: mode === "code" || mode === "zen" && settings.zenStyle === "free" ? undefined : "correct-words-locked",
      initialTarget,
      durationMs: mode === "time" ? settings.duration * 1000 : undefined,
      scoringPolicy:
        mode === "code"
          ? "code"
          : mode === "zen" && settings.zenStyle === "free"
            ? "free"
            : "prose",
      language: pack.id,
      keyboardLayout: p.layout,
      script: pack.script,
      inputMethod: "keyboard-or-composition",
      contentRevision: passage?.revision ?? snippet?.revision ?? (generatedWords && settings.wordPool === 'hard' ? HARD_CONTENT_VERSION : generatedWords && settings.wordPool === 'classic200' && p.language === 'en' ? CLASSIC_CONTENT_VERSION : pack.revision),
      generatorVersion: "forge-content-v2",
      seed,
      punctuation: generatedWords && settings.punctuation,
      numbers: generatedWords && settings.numbers,
      wordCount: mode === "words" ? settings.wordCount : undefined,
      codeLanguage: mode === "code" ? settings.codeLanguage : undefined,
      privacy:
        mode === "custom" || (mode === "zen" && settings.zenStyle === "free")
          ? "private-custom"
          : "public-corpus",
      repeatedContent: repeat !== null,
      rejectIncorrect:
        settings.precisionMode &&
        !(mode === "zen" && settings.zenStyle === "free"),
      settings: {
        tabIndents: mode === "code" && settings.tabIndents,
        contentId: passage?.id ?? snippet?.id ?? pack.id,
        contentAuthor:
          passage?.author ?? snippet?.author ?? pack.provenance.author,
        contentLicense:
          passage?.license ?? snippet?.license ?? pack.provenance.license,
        ...(mode === "quote" ? { quoteLength: settings.quoteLength } : {}),
      },
    };
    // Custom text is committed explicitly by the Start button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    settings,
    p.language,
    p.layout,
    user?.id,
    nonce,
    customReady,
    repeat,
    retestConfiguration,
  ]);
  useEffect(() => {
    setResult(null);
    setError("");
    resetTest();
    appendCounter.current = 0;
  }, [configuration.clientSessionId, resetTest]);
  useEffect(() => {
    if (settings.mode === "keybr") navigate("/learn", { replace: true });
  }, [settings.mode, navigate]);
  const complete = useCallback(
    (finished: SessionResult) => {
      setResult(finished);
      useTestStore.setState({ status: "finished" });
      if (!saved.current.has(finished.clientSessionId)) {
        saved.current.add(finished.clientSessionId);
        void saveSession(finished).catch((cause) =>
          setError(
            cause instanceof Error
              ? cause.message
              : "Saving failed. Export this result before closing.",
          ),
        );
      }
    },
    [saveSession],
  );
  // The results page is long and its reader may be far down it. The next test opens at the top. So does a passage
  // of one's own: on a phone its form ends lower than the words begin.
  useStartAtTop(result ? `result:${result.clientSessionId}` : `test:${nonce}:${settings.mode === "custom" && customReady}`);
  const next = () => {
    setResult(null);
    setRepeat(null);
    setRetestConfiguration(null);
    if (settings.mode === "custom") setCustomReady(false);
    // Stay on this page: leaving /1-minute-typing-test closed the touch keyboard and lost the page's address.
    if (retestId) setParams({});
    setNonce((value) => value + 1);
  };
  const repeatPassage = () => {
    if (!result) return;
    setRetestConfiguration({
      ...result.configuration,
      clientSessionId: crypto.randomUUID(),
      initialTarget: result.targetText,
      repeatedContent: true,
      challengeId: undefined,
      paused: false,
    });
    setCustomReady(true);
    setResult(null);
  };
  const onStatus = useCallback(
    (status: SessionSnapshot["status"]) => {
      const mapped =
        status === "finished"
          ? "finished"
          : status === "ready"
            ? "idle"
            : "running";
      if (mapped === "running" && useTestStore.getState().status !== mapped)
        prepareSessionResults();
      // Input/timer snapshots keep reporting their status. Publish only a real
      // transition so store subscribers do not rebuild the page shell per key.
      useTestStore.setState((state) =>
        state.status === mapped ? state : { status: mapped },
      );
    },
    [],
  );
  // Several addresses open this page. Each names itself the way its search result does.
  const heading = SEO_ROUTE_DATA[pathname.replace(/(.)\/+$/, "$1")]?.h1 ?? "Typing practice";
  return (
    <div className="forge-shell practice-shell">
      <Header />
      <main
        id="main-content"
        className={`forge-main ${result ? "" : "practice-main"}`}
      >
        {!result && (
          <>
            <h1 className="sr-only">{heading}</h1>
            {retestConfiguration ? (
              <div className="panel p-4 mb-8 flex flex-wrap justify-between gap-3 items-center text-sm">
                <span>
                  Repeated passage · {configuration.mode} · original language
                  and layout
                </span>
                <button className="forge-button-secondary" onClick={next}>
                  Fresh test
                </button>
              </div>
            ) : (
              <TestSettings />
            )}
            {!retestConfiguration && p.language === "hi" && (
              <p className="text-sm text-muted-foreground mb-6">
                <Link className="inline-flex min-h-11 items-center text-primary underline underline-offset-4" to="/hindi-typing-test">Take the Hindi test with your keyboard: InScript, Remington GAIL or Kruti Dev</Link>
              </p>
            )}
            {configuration.mode === "custom" && customReady && plainSigns && (
              <p role="status" className="text-sm text-muted-foreground mb-4">
                Curly quotes, long dashes and other signs without a key were changed to the ones on your keyboard.
              </p>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive panel p-4 mb-5">
            {error}
          </p>
        )}
        {result ? (
          <>
          <ResultsLoader
            result={result}
            onRestart={next}
            quickRestart
            onRepeat={repeatPassage}
            saveStatus={syncState}
            onRetrySave={() => void retrySync()}
            onCloudConsent={() => {
              if (
                window.confirm(
                  "Allow this session’s target text, typed text and input evidence to be stored in your account?",
                )
              )
                void enableCloudStorage(result.clientSessionId).catch(
                  (cause) => setError(String(cause)),
                );
            }}
          />
          {/* Shown only after a finished test, well below the result actions. */}
          <LazyAdSlot placement="results" className="mt-16" />
          </>
        ) : configuration.mode === "custom" && !customReady ? (
          <section className="panel p-6">
            <h2 className="font-medium mb-2">Bring your own passage</h2>
            <p className="text-sm text-muted-foreground mb-5">
              Paste up to 10,000 characters to practise. Your text stays
              private on this device.
            </p>
            <label htmlFor="custom-passage" className="sr-only">
              Custom practice passage
            </label>
            <textarea
              id="custom-passage"
              className="forge-input min-h-48 font-mono leading-relaxed"
              value={custom}
              maxLength={10000}
              onChange={(e) => {
                setCustom(e.target.value);
                if (!e.target.value) setPackLanguage(null);
              }}
              placeholder="Add something you want to get better at typing…"
            />
            <button
              className="forge-button mt-4"
              data-starts-typing
              disabled={!custom.trim()}
              onClick={() => {
                try { const clean = sanitizeCustomPassage(custom), typeable = typeablePunctuation(clean.text); setCustom(typeable.text); setPlainSigns(typeable.changed); setError(clean.removedControls ? `${clean.removedControls} unsupported control characters were removed.` : ''); setCustomReady(true); }
                catch (cause) { setError(cause instanceof Error ? cause.message : 'Check your custom passage.'); }
              }}
            >
              Start private practice
              <ArrowUpRight size={16} />
            </button>
            <Suspense fallback={null}>
              <PracticePackPicker
                text={custom}
                language={packLanguage ?? p.language}
                onPick={(text, language) => {
                  setCustom(text);
                  setPackLanguage(language);
                }}
              />
            </Suspense>
          </section>
        ) : (
          <TypingArea
            key={configuration.clientSessionId}
            configuration={configuration}
            onTestComplete={complete}
            onRestart={next}
            onStatusChange={onStatus}
            autoFocus={nonce > 0 ? true : undefined}
            appendContent={
              ["time", "zen"].includes(configuration.mode) &&
              configuration.scoringPolicy === "prose"
                ? () =>
                    generateConfiguredWords(
                      configuration.language || "en",
                      80,
                      `${configuration.seed}:${++appendCounter.current}`,
                      { classic: configuration.contentRevision === CLASSIC_CONTENT_VERSION, hard: configuration.contentRevision === HARD_CONTENT_VERSION, numbers: configuration.numbers, punctuation: configuration.punctuation },
                    )
                : undefined
            }
          />
        )}
      </main>
      {/* Below the test, so the typing screen itself stays as it was. */}
      <div className="mx-auto w-full max-w-[1232px] px-5 sm:px-8">
        <PageGuide heading="About this typing test" links />
      </div>
      <Footer />
    </div>
  );
}
