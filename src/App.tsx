import { Suspense, useEffect, useRef, useState } from "react";
import { lazy as part } from "@/common/part";
import { lazyPage } from "@/lib/lazy-page";
import { optionalPart } from "@/lib/optional-part";
import { useToast } from "@/hooks/use-toast";
const Toaster = part(() =>
  import("@/components/ui/toaster").then((module) => ({
    default: module.Toaster,
  })),
);
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { ErrorBoundary } from "@/components/layout/ErrorBoundary";
import { AccountWorkspace } from "@/components/layout/AccountWorkspace";
import "./index.css";
import { applyRouteSeo } from "@/lib/seo";
import { APP_ROUTER_BASENAME } from "@/lib/deployment";
import { getUiLocale, setUiLocale } from '@/i18n';
import { ADS_BUILD_ENABLED } from "@/lib/ads/build-flag";
import { articles as BLOG_ARTICLES } from "virtual:blog";
import { SHARED_ACCOUNT } from "@/lib/shared-account";
import { isBackendConfigured } from "@/services/php-api";
import { watchTour } from "@/tour";
import { startCommon } from "@/common/start";
const PwaStatus = optionalPart(() =>
  import("@/components/layout/PwaStatus").then((module) => ({
    default: module.PwaStatus,
  })),
);
const CommandPalette = part(() =>
  import("@/components/layout/CommandPalette").then((module) => ({
    default: module.CommandPalette,
  })),
);
// A page that cannot be fetched is ErrorBoundary's: it says so and offers the way back.
const Learn = lazyPage(() => import("./pages/Learn"));
const Lessons = lazyPage(() => import("./pages/Lessons"));
const Index = lazyPage(() => import("./pages/Index"));
const Stats = lazyPage(() => import("./pages/Stats"));
const Leaderboard = lazyPage(() => import("./pages/Leaderboard"));
const Profile = lazyPage(() => import("./pages/Profile"));
const Auth = SHARED_ACCOUNT ? lazyPage(() => import("./pages/SharedAuth")) : lazyPage(() => import("./pages/Auth"));
const Race = lazyPage(() => import("./pages/Race"));
const GamesHub = lazyPage(() => import("./arcade/ui/GamesHub"));
const GamePage = lazyPage(() => import("./arcade/ui/GamePage"));
const TimedTest = lazyPage(() => import("./pages/TimedTest"));
const CoachingClass = lazyPage(() => import("./pages/CoachingClass"));
const AverageTypingSpeed = lazyPage(() => import("./pages/AverageTypingSpeed"));
const Blog = lazyPage(() => import("./pages/Blog"));
const BlogPost = lazyPage(() => import("./pages/BlogPost"));
const Ranked = lazyPage(() => import("./pages/Ranked"));
const Settings = lazyPage(() => import("./pages/Settings"));
const About = lazyPage(() => import("./pages/About"));
const KeyboardLab = lazyPage(() => import("./pages/KeyboardLab"));
const NotFound = lazyPage(() => import("./pages/NotFound"));
const Privacy = lazyPage(() => import("./pages/Privacy"));
const Terms = lazyPage(() => import("./pages/Terms"));
const Contact = lazyPage(() => import("./pages/Contact"));
const Feedback = lazyPage(() => import("./pages/Feedback"));
const Offline = lazyPage(() => import("./pages/Offline"));
const TouchTyping = lazyPage(() => import("./pages/TouchTyping"));
const Studio = lazyPage(() => import("./pages/Studio"));
const Progression = lazyPage(() => import("./pages/Progression"));
const Classroom = lazyPage(() => import("./pages/Classroom"));
const Friends = lazyPage(() => import('./pages/Friends'));
const Arena = lazyPage(() => import('./pages/Arena'));
const IndicTypingTest = lazyPage(() => import("./pages/IndicTypingTest"));
const HindiTestPage = lazyPage(() => import("./pages/hindi/HindiTestPage"));
const HindiTutorPage = lazyPage(() => import("./pages/hindi/HindiTutorPage"));
const HindiChartPage = lazyPage(() => import("./pages/hindi/HindiChartPage"));
const HindiCertificatePage = lazyPage(() => import("./pages/hindi/HindiCertificatePage"));
const VerifyCertificatePage = lazyPage(() => import("./pages/hindi/VerifyCertificatePage"));
const HindiAdminPage = lazyPage(() => import("./pages/hindi/HindiAdminPage"));
const AdLayer = ADS_BUILD_ENABLED ? optionalPart(() => import("./components/ads/AdLayer")) : null;
const SparowAccount = SHARED_ACCOUNT ? part(() => import('./components/layout/SparowAccount')) : null;
const LocalReminderRuntime = optionalPart(() => import('./components/progression/LocalReminderRuntime'));
function DeferredEngagement() {
  const owner = useAuth().user?.id ?? 'guest';
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const prepare = () => {
      try { if (JSON.parse(localStorage.getItem(`sparowtype.reminders.v1:${encodeURIComponent(owner)}`) || 'null')?.enabled === true) setLoaded(true); } catch { /* No reminder without explicit stored consent. */ }
    };
    window.addEventListener('pointerdown', prepare, { once: true }); window.addEventListener('keydown', prepare, { once: true }); window.addEventListener('sparowtype:reminders-changed', prepare);
    return () => { window.removeEventListener('pointerdown', prepare); window.removeEventListener('keydown', prepare); window.removeEventListener('sparowtype:reminders-changed', prepare); };
  }, [owner]);
  return loaded ? <Suspense fallback={null}><LocalReminderRuntime /></Suspense> : null;
}
/** Google AdSense rails. Nothing loads unless a publisher ID is configured. */
function DeferredAds() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!AdLayer) return;
    let live = true;
    void import("@/lib/ads/adsense-loader")
      .then(({ whenPageSettled }) => whenPageSettled())
      .then(() => { if (live) setReady(true); })
      .catch(() => { /* An ad filter: the page stays as it is, without ads. */ });
    return () => { live = false; };
  }, []);
  return ready && AdLayer ? <Suspense fallback={null}><AdLayer /></Suspense> : null;
}
function DeferredCommands() {
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const isOpen = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const show = () => {
      if (!isOpen.current)
        returnFocus.current = document.activeElement instanceof HTMLElement
          ? document.activeElement : null;
      isOpen.current = true;
      setLoaded(true);
      setOpen(true);
    };
    const keyboard = (event: KeyboardEvent) => {
      if (
        !event.isComposing &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        if (!event.repeat) {
          if (isOpen.current) {
            isOpen.current = false;
            setOpen(false);
          } else show();
        }
      }
    };
    window.addEventListener("forge:commands", show);
    window.addEventListener("keydown", keyboard);
    // public/theme.js keeps a Ctrl K that came before this.
    const early = window as Window & { sparowEarlyKey?: EventListener; sparowSearch?: boolean };
    if (early.sparowEarlyKey) window.removeEventListener("keydown", early.sparowEarlyKey);
    if (early.sparowSearch) show();
    early.sparowSearch = false;
    return () => {
      window.removeEventListener("forge:commands", show);
      window.removeEventListener("keydown", keyboard);
    };
  }, []);
  return loaded ? (
    <Suspense fallback={null}>
      <CommandPalette
        open={open}
        onOpenChange={(next) => { isOpen.current = next; setOpen(next); }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = returnFocus.current;
          if (target?.isConnected && target.getClientRects().length)
            target.focus({ preventScroll: true });
        }}
      />
    </Suspense>
  ) : null;
}
function Notifications() {
  const { toasts } = useToast();
  return toasts.length ? (
    <Suspense fallback={null}>
      <Toaster />
    </Suspense>
  ) : null;
}
function RouteEffects() {
  const { pathname } = useLocation();
  // From here on the opening film is over, so a key that skipped it does not count as typing.
  useEffect(() => { watchTour(); startCommon(); }, []);
  useEffect(() => {
    setUiLocale(getUiLocale());
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    applyRouteSeo(pathname, window.location.origin);
  }, [pathname]);
  return null;
}
export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PreferencesProvider>
          <Notifications />
          {/* Replace the active typing route immediately while a lazy destination loads. */}
          <BrowserRouter basename={APP_ROUTER_BASENAME} useTransitions={false}>
            <RouteEffects />
            <DeferredCommands />
            <DeferredEngagement />
            <DeferredAds />
            {SparowAccount && <Suspense fallback={null}><SparowAccount /></Suspense>}
            <Suspense fallback={null}>
              <PwaStatus />
            </Suspense>
            <Suspense
              fallback={
                // The same words as ApplicationRoot, so the wait does not change its look halfway.
                <main className="workspace-loading" aria-label="Typing workspace">
                  <p role="status">Preparing your typing workspace…</p>
                </main>
              }
            >
              <AccountWorkspace>
                {/* Pages for people playing each other need the PHP server. Without it, old links open the page that does the nearest thing. */}
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/typing-test" element={<Index />} />
                  <Route path="/1-minute-typing-test" element={<TimedTest seconds={60} />} />
                  <Route path="/3-minute-typing-test" element={<TimedTest seconds={180} />} />
                  <Route path="/typing-class-for-coaching-centres" element={<CoachingClass />} />
                  <Route path="/average-typing-speed" element={<AverageTypingSpeed />} />
                  {BLOG_ARTICLES.length > 0 && <Route path="/blog" element={<Blog />} />}
                  {BLOG_ARTICLES.length > 0 && <Route path="/blog/:slug" element={<BlogPost />} />}
                  <Route path="/hindi-typing-test" element={<HindiTestPage />} />
                  <Route path="/hi/hindi-typing-test" element={<HindiTestPage />} />
                  <Route path="/mangal-typing-test" element={<HindiTestPage />} />
                  <Route path="/hi/mangal-typing-test" element={<HindiTestPage />} />
                  <Route path="/remington-gail-typing-test" element={<HindiTestPage />} />
                  <Route path="/hi/remington-gail-typing-test" element={<HindiTestPage />} />
                  <Route path="/inscript-hindi-typing-test" element={<HindiTestPage />} />
                  <Route path="/hi/inscript-hindi-typing-test" element={<HindiTestPage />} />
                  <Route path="/krutidev-typing-test" element={<HindiTestPage />} />
                  <Route path="/hi/krutidev-typing-test" element={<HindiTestPage />} />
                  <Route path="/cpct-typing-test" element={<HindiTestPage />} />
                  <Route path="/hi/cpct-typing-test" element={<HindiTestPage />} />
                  <Route path="/ssc-chsl-hindi-typing-test" element={<HindiTestPage />} />
                  <Route path="/hi/ssc-chsl-hindi-typing-test" element={<HindiTestPage />} />
                  <Route path="/rrb-ntpc-hindi-typing-test" element={<HindiTestPage />} />
                  <Route path="/hi/rrb-ntpc-hindi-typing-test" element={<HindiTestPage />} />
                  <Route path="/hindi-typing" element={<HindiTutorPage />} />
                  <Route path="/hi/hindi-typing" element={<HindiTutorPage />} />
                  <Route path="/hindi-keyboard-chart" element={<HindiChartPage />} />
                  <Route path="/hi/hindi-keyboard-chart" element={<HindiChartPage />} />
                  <Route path="/hindi-typing-certificate" element={<HindiCertificatePage />} />
                  <Route path="/hi/hindi-typing-certificate" element={<HindiCertificatePage />} />
                  <Route path="/verify/:id" element={<VerifyCertificatePage />} />
                  <Route path="/hindi-admin" element={<HindiAdminPage />} />
                  <Route path="/gujarati-typing-test" element={<IndicTypingTest />} />
                  <Route path="/marathi-typing-test" element={<IndicTypingTest />} />
                  <Route path="/indian-language-typing-test" element={<IndicTypingTest />} />
                  <Route path="/learn" element={<Learn />} />
                  <Route path="/lessons" element={<Lessons />} />
                  <Route path="/typing-practice" element={<Learn />} />
                  <Route path="/practice" element={<Learn />} />
                  <Route path="/touch-typing" element={<TouchTyping />} />
                  <Route path="/privacy" element={<Privacy />} />
                  <Route path="/terms" element={<Terms />} />
                  <Route path="/contact" element={<Contact />} />
                  <Route path="/feedback" element={<Feedback />} />
                  <Route path="/offline" element={<Offline />} />
                  <Route path="/stats" element={<Stats />} />
                  <Route path="/leaderboard" element={isBackendConfigured ? <Leaderboard /> : <Navigate to="/stats" replace />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/race" element={<Race />} />
                  <Route path="/games" element={<GamesHub />} />
                  <Route path="/games/:gameId" element={<GamePage />} />
                  <Route path="/typing-games" element={<GamesHub />} />
                  <Route path="/arcade" element={<Navigate to="/games" replace />} />
                  <Route path="/arcade/:gameId" element={<Navigate to="/games" replace />} />
                  <Route path="/progression" element={<Progression />} />
                  <Route path="/studio" element={<Studio />} />
                  <Route path="/classroom" element={<Classroom />} />
                  <Route path="/friends" element={isBackendConfigured ? <Friends /> : <Navigate to="/race" replace />} />
                  <Route path="/arena" element={isBackendConfigured ? <Arena /> : <Navigate to="/race" replace />} />
                  <Route path="/arena/:roomCode" element={isBackendConfigured ? <Arena /> : <Navigate to="/race" replace />} />
                  <Route path="/race/:roomCode" element={isBackendConfigured ? <Race /> : <Navigate to="/race" replace />} />
                  <Route path="/ranked" element={isBackendConfigured ? <Ranked /> : <Navigate to="/race" replace />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/keyboard-lab" element={<KeyboardLab />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </AccountWorkspace>
            </Suspense>
          </BrowserRouter>
        </PreferencesProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
