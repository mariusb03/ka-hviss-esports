# Nupix

Nupix is a CS2 team site for match scoreboards, roster comparisons, 2D replay reviews, first-person highlights, and all-time leaderboards.

## Quality checks

Use Node.js 22.24.0 to match CI. Install the locked dependencies with
`npm ci --ignore-scripts --no-audit`, then run `npm run check` for Prettier,
TypeScript, ESLint, tests, and the production build. The checks use test fixtures
and need no live Leetify API key.

Use `npm test` for the test suite and `npm run typecheck` for the frontend,
Vite config, and strict API and shared TypeScript checks. The backend project
includes TypeScript under `server/`.

`npm run coverage` excludes files under `tests/` from the coverage totals.
`npm run coverage:historical` includes those files for comparison with earlier
reports. Both commands measure only files loaded by the tests. For example,
React UI components that the tests never import are absent from the report.

### GitHub Actions

The **Quality checks** workflow runs for pull requests into `main`, pushes to
`main` or branches under `refactor/`, `fix/`, `test/`, `docs/`, `ci/`,
`feature/`, and `feat/`, and through **Actions → Quality checks → Run workflow**
once manual dispatch is available on the default branch.

The `check` job runs the same quality checks as `npm run check`, using
`npm run coverage` for the single test run. In the run summary, inspect source
line, branch, and function coverage or download the `source-coverage` artifact
for file details. Open the failed step in the job to see the underlying output.
The npm download cache uses `package-lock.json` as its key input.

Push runs test the branch tip and pull request runs test GitHub's merge commit.
Both can run for the same branch update. Concurrency cancels older development
runs within each event and ref, so a push cannot cancel the required PR check.
In-progress runs on `main` are allowed to finish.

The separate **Dependency audit** job runs `npm audit --omit=dev` and a full
`npm audit` with development dependencies included. It reports severity counts
in the summary and stores the npm JSON reports in the `dependency-audit`
artifact. High or critical production findings fail the audit job. Findings in
the full scan are informational, and a failed registry request or invalid report
fails the audit as an execution error. Keep the audit out of the required checks
until its policy is reviewed.

### Protecting main and verifying deployment

- In **GitHub → Settings → Rules → Rulesets** (or **Branches** for classic
  branch protection), target `main`, require pull requests, and select the
  GitHub Actions check named **`check`** from the **Quality checks** workflow
  after it has appeared in a hosted run. Require a review where practical,
  block force pushes and deletion, and consider requiring branches to be up to
  date before merging. [GitHub required status checks](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/collaborating-on-repositories-with-code-quality-features/troubleshooting-required-status-checks)
- The Windows recorder publishes generated updates directly to `main`. Move its
  output to a reviewed publishing PR and verify archive and replay delivery
  before enforcing PR-only updates. If direct publishing must continue
  temporarily, review a dedicated publishing identity with a narrow bypass
  for the PR and status rules and keep force-push and deletion protections
  separate. A broad administrator bypass would also allow application changes
  to skip review.
- In **Vercel → Project Settings → Git**, confirm the connected repository. In
  **Environments → Production → Branch Tracking**, confirm `main`. On a PR,
  verify the Vercel preview URL serves the expected commit and its
  site and API endpoints work. After an authorized merge or recorder push,
  verify the production deployment's commit and smoke-test the live site and
  API. The GitHub Actions build is a local-style quality check. Vercel's Git
  integration owns preview and production deployment.
  [Vercel Git deployments](https://vercel.com/docs/git)

## Development

The Windows recorder requires Node.js 24 or newer. Run `npm run dev` for the Vite UI. The live data endpoints require a Vercel functions environment with `LEETIFY_API_KEY` set on the server. Plain Vite only serves the UI and static assets.

Run `npm run format` to format source files and `npm run check` before publishing. The check runs formatting verification, lint, Node tests, TypeScript checks for both browser and server, and the production build. Generated match data and media stay outside the formatter.

## Where changes belong

- **Roster** lives in `shared/players.ts`. The UI, API allowlist, match aggregation and Steam tools use this list. Update the installed recorder after roster or recorder changes.
- **Data services** live in `server/`. The three thin handlers in `api/` validate query parameters and select the response. `server/leetify.ts` owns upstream requests and caching policy. `team-matches.ts` uses the match and rating rules in `server/domain/` to merge teammate histories by source game ID. `player.ts` creates compact report and comparison responses. Keep Leetify credentials in Vercel.
- **Navigation** goes through `src/routes.ts` and `src/Page.tsx`. Preserve existing hash URLs when adding routes. Matches loads first, with secondary views loaded on demand. `src/data/use-resource.ts` handles request cancellation and retries. Browser code may import server types only.
- **Views** live in `src/components/`. Keep calculations independent of React in `src/data/` and `src/replay/`. The UI owns interactions, local playbook entries, collections, chart geometry and playback. Shared links carry a snapshot. Notes are not stored on Vercel.
- **Replays** use the same parser in the browser worker and Windows recorder. `scripts/replay-competition-plugin.ts` builds aggregate stats for Leaderboards and round evidence for reviews and Map Prep. Full reports and individual motion files load on demand.
- **Publishing** starts with `scripts/steam-sync.mjs`. `scripts/replay-publisher.mjs` stages summaries, motion, video manifests and rendered assets in a dedicated checkout. When adding recorder imports, update the file list in `scripts/install-steam-sync.ps1`. Tests use temporary folders and simulated Git commands.
- **Archives** are generated under `src/data/stat-history/`, `src/replay/published/`, `src/replay/video/`, `public/replay-data/` and `public/highlight-videos/`. Keep old entries to preserve shared links and all-time records.

## Data endpoints

| Request | Response |
| --- | --- |
| `/api/matches` | Nine recent team games, or up to eighteen with `?limit=18` |
| `/api/matches?match=<uuid>` | One team match, including older games available in the upstream history |
| `/api/matches?scope=leaderboards` | Full available team history for archive and leaderboard updates |
| `/api/ratings` | Roster ratings, recent form and Premier chart histories |
| `/api/player?steamId=<id>&view=report` | Profile summary, map performance and ten recent match details |
| `/api/player?steamId=<id>&view=comparison` | Form, maps and player-specific match rows for pairing |
| `/api/player?steamId=<id>` | Original profile and history for older clients |

Match scoreboards use the Leetify feed for headshot percentage, personal form, and time to damage. Each scoreboard can be sorted independently, and stars mark the best values on the displayed team. Synced reports add opening duels, clutch wins, and head-to-head records with links to the exact moment of each duel. Leaderboards preserve performance stats and map results across years and Premier seasons.

See the [site audit and improvement plan](./NUPIX-IMPROVEMENT-PLAN.md) for verification checkpoints and data coverage.

## Windows highlight recorder

The sync checks every 30 minutes while the Windows user is signed in. It can archive stats while CS2 is open. Capturing first-person video requires Steam to be open and CS2 to be closed. The scheduled launcher runs without a console, and the on-demand action queues work through the same task.

Automatic recording selects first-person highlights from matches completed on or after 12 December 2026 in Oslo. The MP4s preserve the native CS2 HUD, kill feed, and game audio, with team voice chat muted. Published clips and their share URLs stay available.

For a Valve match your Steam account missed, open **Use CS2 share code** on that match from the Windows recorder PC. Paste a teammate’s match code or Steam share link and select **Download and record**. The Windows task downloads the demo with CS Demo Manager once Steam is open and CS2 is closed, and matches Valve’s demo details to the selected Nupix game before publishing. A manually supplied share code can be used for older games while Valve’s download is still available.

### Automatic sync for teammates

On the recorder PC, run the following from the repository while signed in to the Windows account that runs the recorder.

1. For an existing recorder, run `powershell -ExecutionPolicy RemoteSigned -File scripts/install-steam-sync.ps1 -Update` to install the updated sync without changing its schedule.
2. Run `node scripts/manage-steam-teammates.mjs api-key` and enter the recorder owner’s [Steam Web API key](https://steamcommunity.com/dev/apikey) in the masked prompt. The key is needed once for the recorder.
3. Run `node scripts/manage-steam-teammates.mjs invite` and send the printed Nupix URL to a teammate. They select their roster name and copy their game authentication code and latest match token from Steam Support. Nupix encrypts those two codes in their browser and downloads a setup file.
4. Save the teammate’s setup file and run `node scripts/manage-steam-teammates.mjs import "C:\path\to\nupix-steam-setup.json"`. The recorder checks the codes with Steam before enrolling the account. Repeat for any teammates whose matches you want to cover.

The next scheduled check follows each connected account’s Steam history. The recorder asks Valve for match metadata first and downloads a demo only after its players, score and time identify a Nupix team match. It uses the normal publication and recording rules, including the CS2-idle safeguard. Credentials are protected by Windows and stay with the recorder’s account. The website and public repository receive no credentials or setup files.

Run `node scripts/manage-steam-teammates.mjs status` to see each account’s connection state. If Steam asks for a newer starter token, repeat the invite and import with a recent match token. Run `node scripts/manage-steam-teammates.mjs remove <SteamID64>` to disconnect an account from the recorder. A teammate can also revoke their game authentication code in Steam Support.

For a fresh setup, install [CS Demo Manager](https://cs-demo-manager.com/docs/installation) and FFmpeg with `ffprobe.exe` in the same directory. Run `scripts/install-steam-sync.ps1` and configure absolute `csdm` and `ffmpeg` executable paths in `%LOCALAPPDATA%\KaHvissReplaySync\capture\settings.json`. Run `scripts/install-nupix-highlight-launcher.ps1` to enable the site's **Record on this PC**, **Record this match**, and **Recorder status** links.

Open **Recorder status** to follow the active match, capture and upload progress, and the link to its published clips. The worker writes its latest result to `%LOCALAPPDATA%\KaHvissReplaySync\last-sync.json`.
