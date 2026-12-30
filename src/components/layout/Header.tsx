import { forwardRef } from "react";
import {
  Keyboard,
  BarChart3,
  Trophy,
  User,
  Swords,
  GraduationCap,
  BookOpen,
  Settings2,
  Command,
  Sun,
  Moon,
  Gamepad2,
  Languages,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { BrandWordmark } from "@/components/brand/BrandMark";
import { usePreferences } from "@/contexts/PreferencesContext";
import { THEMES } from "@/lib/themes";
import { SHARED_ACCOUNT } from '@/lib/shared-account';
import { AccountHeaderButton } from './AccountHeaderButton';
import { useTranslation } from '@/i18n';
import type { MessageId } from '@/i18n/messages';
import { isBackendConfigured } from '@/services/php-api';
const items: { href: string; label: string; icon: typeof Keyboard; aliases?: string[] }[] = [
  { href: "/", label: "Test", icon: Keyboard, aliases: ["/typing-test", "/1-minute-typing-test", "/3-minute-typing-test"] },
  { href: "/learn", label: "Learn", icon: GraduationCap, aliases: ["/typing-practice", "/practice"] },
  { href: "/lessons", label: "Lessons", icon: BookOpen },
  { href: "/race", label: "Race", icon: Swords },
  { href: "/games", label: "Games", icon: Gamepad2, aliases: ["/arcade", "/typing-games"] },
  { href: "/stats", label: "Stats", icon: BarChart3 },
  // Rankings compare accounts, which needs the server.
  ...(isBackendConfigured ? [{ href: "/leaderboard", label: "Rankings", icon: Trophy }] : []),
  { href: "/hindi-typing-test", label: "Hindi", icon: Languages },
];
export const Header = forwardRef<
  HTMLElement,
  React.HTMLAttributes<HTMLElement>
>((props, ref) => {
  const { user } = useAuth();
  const { t } = useTranslation();
  const messageKeys: Record<string, MessageId> = { Test: 'test', Learn: 'learn', Lessons: 'lessons', Race: 'race', Games: 'games', Stats: 'stats', Rankings: 'rankings', Hindi: 'hindi' };
  const { pathname } = useLocation();
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
  const active = (item: (typeof items)[number]) =>
    (item.label === "Hindi" && (path.startsWith("/hi/") || path.includes("hindi") || path.startsWith("/krutidev"))) ||
    item.href === path ||
    item.aliases?.some(alias => path === alias || path.startsWith(alias + "/")) ||
    (item.href !== "/" && path.startsWith(item.href + "/"));
  const { preferences, updatePreferences } = usePreferences();
  const light = THEMES.find((theme) => theme.id === preferences.theme)?.light ?? false;
  return (
    <header ref={ref} className="border-b border-border" {...props}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <div className="max-w-7xl mx-auto px-3 min-[360px]:px-5 sm:px-8 flex items-center justify-between h-20 gap-1 sm:gap-4">
        <Link
          to="/"
          aria-label="SparowTyping home"
          className="flex items-center gap-1.5 min-[360px]:gap-2 shrink-0"
        >
          <BrandWordmark />
        </Link>
        <nav aria-label="Main navigation" className="forge-main-navigation hidden min-[1200px]:flex gap-0.5 shrink-0">
          {items.map((item) => (
            <Link
              key={item.href}
              to={item.href}
              aria-current={active(item) ? "page" : undefined}
              className="forge-chip"
            >
              <item.icon size={15} />
              {t(messageKeys[item.label])}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-1">
          <button
            className="forge-icon-button"
            aria-label={light ? "Switch to dark theme" : "Switch to light theme"}
            title={light ? "Switch to dark theme" : "Switch to light theme"}
            onClick={() => updatePreferences({ theme: light ? "sparow-dark" : "sparow-light" })}
          >
            {light ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <button
            className="forge-icon-button hidden sm:flex"
            aria-label="Search pages and settings"
            title="Commands · Ctrl+K"
            onClick={() => window.dispatchEvent(new Event("forge:commands"))}
          >
            <Command size={18} />
          </button>
          <Link
            to="/settings"
            className="forge-icon-button"
            aria-label="Settings"
          >
            <Settings2 size={19} />
          </Link>
          {SHARED_ACCOUNT && !user ? (
            <AccountHeaderButton />
          ) : (
            <Link
              to={user ? "/profile" : "/auth"}
              aria-label={user ? "Account" : "Sign in"}
              className="forge-button-secondary !px-3"
            >
              <User size={16} />
              <span className="hidden sm:inline">
                {user ? "Account" : "Sign in"}
              </span>
            </Link>
          )}
        </div>
      </div>
      <nav
        aria-label="Mobile navigation"
        className="forge-mobile-navigation min-[1200px]:hidden flex overflow-x-auto gap-1 px-4 pb-1 scrollbar-hide"
      >
        {items.map((item) => (
          <Link
            key={item.href}
            to={item.href}
            aria-current={active(item) ? "page" : undefined}
            className="forge-chip shrink-0"
          >
            <item.icon size={14} />
            {t(messageKeys[item.label])}
          </Link>
        ))}
      </nav>
    </header>
  );
});
Header.displayName = "Header";
