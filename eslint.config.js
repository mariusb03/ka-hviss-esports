import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([
  globalIgnores(["dist", "playwright-report", "test-results"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
    rules: {
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/server/**", "**/api/**", "node:*"],
              allowTypeImports: true,
              message: "Browser modules may only import types from the server. Use an API route for runtime data.",
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      "api/**/*.ts",
      "server/**/*.ts",
      "scripts/**/*.ts",
      "vite.config.ts",
      "playwright.config.ts",
      "eslint.config.js",
      "scripts/**/*.mjs",
      "tests/**/*.mjs",
    ],
    languageOptions: {
      globals: globals.nodeBuiltin,
    },
  },
  {
    files: ["e2e/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.browser, ...globals.nodeBuiltin } },
  },
  {
    files: ["eslint.config.js", "scripts/**/*.mjs", "tests/**/*.mjs"],
    extends: [js.configs.recommended],
  },
]);
