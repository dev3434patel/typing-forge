import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SignalRun } from "@/components/games/SignalRun";
import { useAuth } from "@/hooks/useAuth";
import { Link } from 'react-router-dom';

export default function Games() {
  const { user } = useAuth();
  const owner = user?.id ?? "guest";
  return (
    <div className="forge-shell signal-shell">
      <Header />
      <main id="main-content" className="forge-main signal-main">
        <div className="signal-page-heading">
          <div>
            <h1 className="signal-title">Signal Run</h1>
            <p className="signal-subtitle">Eighteen words. Three horizons. Bring the network back to life.</p>
          </div>
          <nav className="signal-page-links" aria-label="More games">
            <Link to="/arcade">All arcade games</Link>
            <Link to="/progression">Daily quests</Link>
          </nav>
        </div>
        <SignalRun key={owner} owner={owner} />
      </main>
      <Footer />
    </div>
  );
}
