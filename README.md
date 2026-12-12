# React + TypeScript + Vite

## Quality checks

Use Node.js 22.24.0 to match CI. Install the locked dependencies with
`npm ci --ignore-scripts --no-audit`, then run `npm run check` for TypeScript,
ESLint, tests, and the production build. The checks use test fixtures and need
no live Leetify API key.

Use `npm test` for the test suite and `npm run typecheck` for the frontend,
Vite config, and strict API and shared TypeScript checks. The backend project
also includes TypeScript under `server/` when that directory is added.

`npm run coverage` excludes files under `tests/` from the coverage totals.
`npm run coverage:historical` includes those files for comparison with earlier
reports. Both commands measure only files loaded by the tests. For example,
React UI components that the tests never import are absent from the report.

## Nupix first-person highlights

The Windows Steam replay sync can publish up to three first-person clips per recent team match. It prioritizes roster multikills and picks one clip per round. The task checks every 30 minutes while the Windows user is signed in. Steam must be open and CS2 must be closed for the task to start a capture. CS Demo Manager opens the demo and disables all player voices before recording. FFmpeg produces 720p MP4s with game audio. Published clips appear in the Highlights collection and in each match replay. Use **Share** on a clip to copy its direct link. The worker publishes each clip's player, map, and match date for filtering and sorting. Recent silent clips are upgraded when the original demo is still available.

For a fresh setup, install [CS Demo Manager](https://cs-demo-manager.com/docs/installation) and Windows FFmpeg with `ffprobe.exe` in the same directory. Configure FFmpeg in CS Demo Manager or install it using CS Demo Manager’s video settings. Run `scripts/install-steam-sync.ps1`, then create `%LOCALAPPDATA%\KaHvissReplaySync\capture\settings.json` with absolute `csdm` and `ffmpeg` executable paths. This file enables captures. The worker writes its latest result to `%LOCALAPPDATA%\KaHvissReplaySync\last-sync.json`.

Run `scripts/install-nupix-highlight-launcher.ps1` once on the Windows account that runs the recorder. **Record on this PC** on the Highlights page then starts the existing replay task on demand. The browser may ask to open the local recorder the first time.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
