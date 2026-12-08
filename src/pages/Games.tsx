import { Gamepad2 } from "lucide-react";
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
            <p className="eyebrow inline-flex items-center gap-2">
              <Gamepad2 size={15} /> A TYPING JOURNEY
            </p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Signal Run
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Eighteen words. Three horizons. Bring the network back to life.
            </p>
          </div>
          <div className="flex flex-wrap gap-2"><Link className="forge-button-secondary" to="/arcade">Explore the arcade <span aria-hidden="true">↗</span></Link><Link className="forge-button-secondary" to="/progression">Your daily quests</Link></div>
        </div>
        <SignalRun key={owner} owner={owner} />
      </main>
      <Footer />
    </div>
  );
}
