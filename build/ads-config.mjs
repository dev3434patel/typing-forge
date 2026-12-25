// Build-time AdSense settings shared by Vite, the hosting packager and tests.
// The browser-side equivalent is src/lib/ads/config.ts.

/** The app's original policy. Builds without AdSense enforce it via <meta>. */
export const STRICT_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https: wss:; worker-src 'self' blob:; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

/** Google hosts that serve the AdSense loader, ad scripts and the consent (CMP) message. */
export const ADSENSE_SCRIPT_HOSTS = [
  "https://pagead2.googlesyndication.com",
  "https://*.googlesyndication.com",
  "https://fundingchoicesmessages.google.com",
  "https://*.fundingchoicesmessages.google.com",
  "https://*.google.com",
  "https://*.gstatic.com",
  "https://*.doubleclick.net",
  "https://*.googleadservices.com",
  "https://*.googletagservices.com",
  "https://*.adtrafficquality.google",
];

/**
 * The header policy served by every host. It permits AdSense: Google's loader
 * and consent scripts, ad iframes and tracking pixels from any HTTPS origin.
 * Builds without a publisher ID add STRICT_CSP as a <meta> policy, and the
 * browser enforces both, so those builds keep the original strict behaviour.
 */
export const HEADER_CSP = [
  "default-src 'self'",
  `script-src 'self' ${ADSENSE_SCRIPT_HOSTS.join(" ")}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https: wss:",
  "frame-src https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

/** frame-ancestors is not allowed in a <meta> policy; the header still sends it. */
export const STRICT_META_CSP = STRICT_CSP.replace("; frame-ancestors 'none'", "");

/** Google's AdSense certification authority ID, the same for every publisher. */
export const GOOGLE_ADS_TXT_CERTIFICATION = "f08c47fec0942fa0";

/**
 * SparowTyping's own AdSense publisher ID (public: it is printed in ads.txt and
 * the page source). Used when VITE_ADSENSE_CLIENT is not set, so every
 * deployment carries the verification tag and ads.txt without extra setup.
 * Set VITE_ADSENSE_DISABLED=true for an ad-free build.
 */
export const DEFAULT_ADSENSE_CLIENT = "ca-pub-3257664301441929";

export function adsenseClient(environment = {}) {
  const client = (environment.VITE_ADSENSE_CLIENT || DEFAULT_ADSENSE_CLIENT).trim();
  return /^ca-pub-\d{16}$/.test(client) && (environment.VITE_ADSENSE_DISABLED || "").trim() !== "true"
    ? client
    : "";
}

/**
 * SparowTyping's AdSense display units (created 23 Dec 2026 in the publisher
 * account above). Slot IDs are public: they appear in every page's markup.
 * A VITE_ADSENSE_SLOT_* variable overrides the matching default.
 */
export const DEFAULT_ADSENSE_SLOTS = Object.freeze({
  VITE_ADSENSE_SLOT_RAIL_LEFT: "9746899907",
  VITE_ADSENSE_SLOT_RAIL_RIGHT: "8761121298",
  VITE_ADSENSE_SLOT_IN_CONTENT: "5141440482",
  VITE_ADSENSE_SLOT_RESULTS: "7120736568",
  VITE_ADSENSE_SLOT_FOOTER: "2515277144",
});

/**
 * Slot IDs for the build. A set variable wins, and an explicitly empty one
 * turns that placement off. The built-in IDs are used only for SparowTyping's
 * own publisher ID, never paired with another account. Empty when ads are off.
 */
export function adsenseSlots(environment = {}) {
  const client = adsenseClient(environment);
  const ownAccount = client === DEFAULT_ADSENSE_CLIENT;
  return Object.fromEntries(
    Object.entries(DEFAULT_ADSENSE_SLOTS).map(([name, fallback]) => {
      if (!client) return [name, ""];
      const value = environment[name];
      if (value !== undefined) return [name, value.trim()];
      return [name, ownAccount ? fallback : ""];
    }),
  );
}

export function adsTxt(client) {
  return `google.com, ${client.replace(/^ca-/, "")}, DIRECT, ${GOOGLE_ADS_TXT_CERTIFICATION}\n`;
}
