/** The two SparowTech blues, #283895 and #2BAAE2, are the accent on every Sparow site. On dark the bright one leads. */
export const baseDark = {
  background: "#0F1218",
  surface: "#171B23",
  raised: "#1F242E",
  hover: "#272D39",
  border: "#2A303B",
  borderStrong: "#717A8A",
  text: "#ECEFF4",
  secondary: "#C3CAD6",
  muted: "#A3ABB9",
  accent: "#2BAAE2",
  // A paler blue is the secondary accent; accent2Text is its small-text tint.
  accent2: "#7CC3F0",
  accent2Text: "#A6DCF5",
  accentHover: "#62C2EC",
  accentInk: "#06202E",
  correct: "#ECEFF4",
  error: "#FF6B6B",
  errorSurface: "#2A1214",
  extra: "#FF6B6B",
  success: "#5BD19A",
  info: "#A6DCF5",
};
export type ThemeColors = typeof baseDark;
export interface ForgeTheme {
  id: string;
  name: string;
  light: boolean;
  colors: ThemeColors;
}
const variant = (
  id: string,
  name: string,
  changes: Partial<ThemeColors>,
  light = false,
): ForgeTheme => ({ id, name, light, colors: { ...baseDark, ...changes } });
const lightColors: ThemeColors = {
  background: "#F4F6FA",
  surface: "#FFFFFF",
  raised: "#EEF1F7",
  hover: "#E3E9F4",
  border: "#DFE3EB",
  borderStrong: "#7E8696",
  text: "#141824",
  secondary: "#474F5E",
  muted: "#565E6E",
  accent: "#283895",
  accent2: "#2F5FB8",
  accent2Text: "#28509E",
  accentHover: "#1D2A73",
  accentInk: "#FFFFFF",
  correct: "#141824",
  error: "#B42336",
  errorSurface: "#FDE9ED",
  extra: "#9F2B42",
  success: "#12683D",
  info: "#28509E",
};
export const THEMES: ForgeTheme[] = [
  variant("sparow-dark", "Sparow dark", {}),
  { id: "sparow-light", name: "Sparow light", light: true, colors: lightColors },
  variant("graphite", "Graphite", {
    background: "#111111",
    surface: "#191919",
    raised: "#222222",
    hover: "#292929",
    border: "#383838",
    borderStrong: "#818181",
    muted: "#9191A6",
    accent: "#E4E4E4",
    accentHover: "#FFFFFF",
    accentInk: "#161616",
  }),
  variant("midnight-blue", "Midnight blue", {
    background: "#090F1C",
    surface: "#101A2C",
    raised: "#17243A",
    hover: "#20304B",
    accent: "#88C8FF",
    accentHover: "#B2DBFF",
    accentInk: "#071B2D",
    muted: "#9999AE",
    error: "#FF6882",
    extra: "#FF6882",
  }),
  variant("ember", "Ember", {
    background: "#150D0D",
    surface: "#211615",
    raised: "#2B1D1B",
    hover: "#382624",
    accent: "#FFAF89",
    accentHover: "#FFC8AD",
    accentInk: "#321209",
    border: "#493631",
    muted: "#9292A7",
    error: "#FF5675",
    extra: "#FF5675",
  }),
  variant("mono-ink", "Mono ink", {
    background: "#080808",
    surface: "#121212",
    raised: "#1D1D1D",
    hover: "#292929",
    text: "#FFFFFF",
    correct: "#FFFFFF",
    muted: "#A8A8A8",
    secondary: "#C4C4C4",
    accent: "#FFFFFF",
    accentHover: "#DDDDDD",
    accentInk: "#000000",
    border: "#404040",
    borderStrong: "#919191",
  }),
  {
    id: "paper",
    name: "Paper",
    light: true,
    colors: {
      ...lightColors,
      background: "#F5F1E8",
      surface: "#FFFCF5",
      raised: "#ECE6D9",
      hover: "#E5DECE",
      text: "#292820",
      correct: "#292820",
      muted: "#676150",
      secondary: "#575242",
      accent: "#655016",
      accentHover: "#4D3C0F",
      border: "#CFC6B2",
    },
  },
  variant("aurora", "Aurora", {
    background: "#0A1314",
    surface: "#111F21",
    raised: "#182A2D",
    hover: "#223A3E",
    border: "#35494C",
    accent: "#86E5C6",
    accentHover: "#B0F4DF",
    accentInk: "#07271F",
    muted: "#A1A1B6",
    error: "#FF8098",
    extra: "#FF8098",
  }),
  variant("skyline", "Skyline", { accent: "#77D4FF", accentHover: "#A3E4FF" }),
  variant("lavender", "Lavender", { accent: "#D0BCFF", accentHover: "#E0D4FF" }),
  variant("rose", "Rose quartz", { accent: "#FFB5D0", accentHover: "#FFD0E1" }),
  variant("citrus", "Citrus", { accent: "#FFE08A", accentHover: "#FFEAB0" }),
  variant("mint", "Mint terminal", { accent: "#8BF0BF", accentHover: "#B2F7D5" }),
  variant("ocean", "Ocean glass", { accent: "#82E8E1", accentHover: "#B0F3EE" }),
  variant("peach", "Peach studio", { accent: "#FFC29E", accentHover: "#FFD8C0" }),
  variant("iris", "Iris", { accent: "#BBC8FF", accentHover: "#DBE1FF" }),
  variant("forge-amber", "Forge amber", { accent: "#F5B83D", accentHover: "#FFD375" }),
  variant("orchid", "Orchid", { accent: "#ECB5FF", accentHover: "#F4D1FF" }),
  variant("ice", "Polar ice", { accent: "#B4ECFF", accentHover: "#DAF6FF" }),
  variant("sand", "Desert dusk", { accent: "#EAD4AD", accentHover: "#F5E6CB" }),
  variant("high-contrast", "High contrast", {
    background: "#000000", surface: "#000000", raised: "#000000", hover: "#111111",
    text: "#FFFFFF", correct: "#FFFFFF", muted: "#FFFFFF", secondary: "#FFFFFF",
    accent: "#FFFFFF", accentHover: "#FFFFFF", accentInk: "#000000",
    border: "#FFFFFF", borderStrong: "#FFFFFF", error: "#FFB5C5", extra: "#FFB5C5",
  }),
];
/** Legacy preference values keep their meaning after the brand/theme rename. */
export function resolveThemeId(id: unknown): string | undefined {
  const candidate = id === "forge-dark"
    ? "sparow-dark"
    : id === "forge-light"
      ? "sparow-light"
      : id;
  return THEMES.some((theme) => theme.id === candidate) ? candidate as string : undefined;
}
export function hexToHsl(hex: string): string {
  const rgba = hex.match(/^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*\)$/);
  const [r, g, b] = rgba
    ? rgba.slice(1, 4).map((value) => Number(value) / 255)
    : hex.replace("#", "").match(/../g)!.slice(0, 3).map((v) => parseInt(v, 16) / 255);
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min,
    l = (max + min) / 2;
  let h = 0;
  if (d)
    h =
      max === r
        ? (g - b) / d + (g < b ? 6 : 0)
        : max === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return `${(h * 60).toFixed(2)} ${(s * 100).toFixed(2)}% ${(l * 100).toFixed(2)}%${rgba ? ` / ${rgba[4]}` : ""}`;
}
export const START_THEME_KEY = "sparowtype.start-theme";
export function applyTheme(id: string, root = document.documentElement) {
  applyThemeDefinition(THEMES.find((t) => t.id === resolveThemeId(id)) || THEMES[0], root);
}
export function applyThemeDefinition(theme: ForgeTheme, root = document.documentElement) {
  const c = theme.colors;
  root.dataset.theme = theme.id;
  root.classList.toggle("dark", !theme.light);
  root.style.colorScheme = theme.light ? "light" : "dark";
  if (typeof document !== "undefined" && root === document.documentElement) {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c.background);
    try {
      // public/theme.js reads this before the first paint of the next visit.
      localStorage.setItem(START_THEME_KEY, theme.light ? "light" : "dark");
    } catch {
      /* The next visit starts light. */
    }
  }
  const aliases: Record<string, string> = {
    background: c.background,
    foreground: c.text,
    card: c.surface,
    "card-foreground": c.text,
    popover: c.raised,
    "popover-foreground": c.text,
    primary: c.accent,
    "primary-foreground": c.accentInk,
    secondary: c.raised,
    "secondary-foreground": c.text,
    muted: c.raised,
    "muted-foreground": c.muted,
    "ui-accent": c.hover,
    "accent-foreground": c.text,
    destructive: c.error,
    "destructive-foreground": c.background,
    "ui-success": c.success,
    "success-foreground": c.background,
    warning: c.accent,
    "warning-foreground": c.accentInk,
    "ui-border": c.border,
    input: c.borderStrong,
    ring: c.accent,
    "typing-correct": c.correct,
    "typing-error": c.error,
    "typing-current": c.accent,
    "typing-upcoming": c.muted,
    "typing-bg": c.background,
  };
  Object.entries(c).forEach(([key, value]) =>
    root.style.setProperty(`--forge-${key}`, value),
  );
  Object.entries(aliases).forEach(([key, value]) =>
    root.style.setProperty(`--${key}`, hexToHsl(value)),
  );
  Object.entries({
    bg: c.background,
    surface: c.surface,
    "surface-1": c.surface,
    "surface-2": c.raised,
    border: c.border,
    text: c.text,
    "text-dim": c.muted,
    "text-muted": c.muted,
    accent: c.accent,
    "accent-ink": c.accentInk,
    // The names that the parts shared by all Sparow sites use.
    "accent-fill": c.accent,
    "on-accent": c.accentInk,
    correct: c.correct,
    "accent-2": c.accent2,
    accent2: c.accent2,
    "text-accent-2": c.accent2Text,
    error: c.error,
    success: c.success,
  }).forEach(([key, value]) => root.style.setProperty(`--${key}`, value));
}
