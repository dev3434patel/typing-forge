import axe from "axe-core";

/**
 * axe-core with one exception. "Typing" in the logo is drawn in SparowTech's own light blue
 * (#2BAAE2), and WCAG 1.4.3 sets no contrast minimum for text that is part of a logo.
 * Every other text is still checked.
 */
export const axeSource = `${axe.source};
axe.configure({ rules: [{ id: "color-contrast", selector: "*:not(.brand-wordmark-accent)" }] });`;
