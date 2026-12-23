import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist",
      "dist-static-*",
      "packages/*/dist",
      "coverage",
      "playwright-report",
      "test-results",
      "audit",
      "delivery",
      "hosting-build",
      "hosting-archive",
      ".hosting-stage-*",
      "backend/storage",
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    files: [
      "src/components/ui/**/*.tsx",
      "src/hooks/useAuth.tsx",
      "src/pages/Settings.tsx",
      "src/toolkit/react.tsx",
      "examples/**/*.tsx",
    ],
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
);
