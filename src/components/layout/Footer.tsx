import { forwardRef } from "react";
import { Link } from "react-router-dom";
import { BrandWordmark } from "@/components/brand/BrandMark";
import { LazyAdSlot } from "@/components/ads/LazyAdSlot";
import { ADS_BUILD_ENABLED } from "@/lib/ads/build-flag";
import { CookieLink } from "@/cookies/CookieLink";
import { articles } from "virtual:blog";
import { tourLink } from "@/tour";
import { AllTools } from "@/common/AllTools";
import { SHARED_ACCOUNT } from "@/lib/shared-account";
import "./sparow-account.css";
export const Footer = forwardRef<
  HTMLElement,
  React.HTMLAttributes<HTMLElement>
>((props, ref) => (
  <>
  <LazyAdSlot placement="footer" className="mt-12 mb-8" />
  <footer ref={ref} className="border-t border-border mt-auto" {...props}>
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6 flex flex-wrap justify-between gap-4 text-xs text-muted-foreground">
      <span className="flex flex-wrap gap-x-4 gap-y-2 items-center">
        <BrandWordmark /> Find your rhythm.
      </span>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <Link to="/about" className="inline-flex min-h-11 items-center hover:text-foreground">
          About & metrics
        </Link>
        <Link to="/settings" className="inline-flex min-h-11 items-center hover:text-foreground">
          Preferences & data
        </Link>
        <Link to="/touch-typing" className="inline-flex min-h-11 items-center hover:text-foreground">Touch typing guide</Link>
        <Link to="/average-typing-speed" className="inline-flex min-h-11 items-center hover:text-foreground">Average typing speed</Link>
        {articles.length > 0 && <Link to="/blog" className="inline-flex min-h-11 items-center hover:text-foreground">Blog</Link>}
        <Link to="/1-minute-typing-test" className="inline-flex min-h-11 items-center hover:text-foreground">1 minute test</Link>
        <Link to="/hindi-typing-test" className="inline-flex min-h-11 items-center hover:text-foreground">Hindi typing test</Link>
        <Link to="/gujarati-typing-test" className="inline-flex min-h-11 items-center hover:text-foreground">Gujarati typing test</Link>
        <Link to="/indian-language-typing-test" className="inline-flex min-h-11 items-center hover:text-foreground">Indian languages</Link>
        <Link to="/games" className="inline-flex min-h-11 items-center hover:text-foreground">Typing games</Link>
        <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-foreground">Privacy</Link>
        <Link to="/terms" className="inline-flex min-h-11 items-center hover:text-foreground">Terms</Link>
        <Link to="/contact" className="inline-flex min-h-11 items-center hover:text-foreground">Contact</Link>
        <Link to="/feedback" className="inline-flex min-h-11 items-center hover:text-foreground">Problems and ideas</Link>
        <Link to={tourLink.en.href} className="inline-flex min-h-11 items-center hover:text-foreground">{tourLink.en.label}</Link>
        <CookieLink ads={ADS_BUILD_ENABLED} className="inline-flex min-h-11 items-center hover:text-foreground" />
        <Link to="/offline" className="inline-flex min-h-11 items-center hover:text-foreground">Offline</Link>
        <Link to="/progression" className="inline-flex min-h-11 items-center hover:text-foreground">Your journey</Link>
        <Link to="/keyboard-lab" className="inline-flex min-h-11 items-center hover:text-foreground">Keyboard Lab</Link>
        <Link to="/classroom" className="inline-flex min-h-11 items-center hover:text-foreground">Typing class</Link>
        <Link to="/typing-class-for-coaching-centres" className="inline-flex min-h-11 items-center hover:text-foreground">For coaching centres</Link>
        {/* The other Sparow sites share the account, so an installation without it does not list them. */}
        {SHARED_ACCOUNT && <AllTools here="typing" className="w-full" />}
        <span className="py-3">SparowTyping © {new Date().getFullYear()}</span>
      </div>
    </div>
  </footer>
  </>
));
Footer.displayName = "Footer";
