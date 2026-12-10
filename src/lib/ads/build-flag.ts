declare const __SPAROWTYPE_ADS__: boolean | undefined;

/**
 * Build-time constant (vite.config.ts `define`). When a build has no AdSense
 * publisher ID this is a literal `false`, so the bundler drops every ad module
 * and the initial bundle is exactly what it was before ads existed.
 */
export const ADS_BUILD_ENABLED: boolean =
  typeof __SPAROWTYPE_ADS__ === "boolean" && __SPAROWTYPE_ADS__;
