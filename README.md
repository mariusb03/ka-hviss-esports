# Nupix

Nupix is a CS2 team site for match scoreboards, roster comparisons, 2D replay reviews, first-person highlights, and all-time leaderboards.

## Match night and team history

Open **Team → Match Night HQ** to edit the local five, simulate a veto and return with the deciding map. Refresh results between games. The last session includes every recorded lineup with consecutive finishes at most two hours apart. The shared calculations live in `src/data/session-report.ts`. The awards ceremony and PNG export run on the device.

- **Tactical Map Room** links drills to lost rounds when a majority of at least three observed outcomes went against the squad. Flash totals use full-match player records once per demo, even when a single round is selected.
- **Hall of Fame** shows first record setters and earlier marks. **Weekly magazine** compares UTC weeks. A map upset means a win after winning fewer than 40% of the previous five to ten games on that map in the same mode.
- **Player evolution** in the player profile compares rolling five-game windows of recorded Leetify ratings. Missing ratings do not count as zero.
- **Team room** uses the existing authenticated vote command for match reactions and player picks. The reference prefixes are `reaction:` and `mvp:` followed by the archive key. The body contains a reaction code or roster Steam ID. The latest loaded vote per owner counts across historical IDs. Counts cover the returned room history only. Guests cannot submit these ballots. Device practice uses a separate local store. Players can pass a device around and copy the practice tally. These entries never sync or replace failed authenticated writes.
- **Highlights** starts with 60 queue entries and expands through the selected clip. Jump to clip always includes the complete filtered selection.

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

Install the pinned Chromium build with `npm exec --offline -- playwright install chromium`.
On a fresh Linux machine use `npm exec --offline -- playwright install --with-deps chromium`.
Build with `npm run build`, then run `npm run test:e2e`. Use `npm run test:e2e:headed`
to watch the run and `npm run test:e2e:report` to open the latest report.
Stop any server on ports 4173 or 4174 before testing. The suite starts its own
loopback preview and a Vite development server for mounted React lifecycle tests.

### GitHub Actions

The **Quality checks** workflow runs for pull requests into `main`, pushes to
`main`, and manual dispatch from **Actions → Quality checks → Run workflow**.
Updating an open PR runs its checks. A development branch without a PR has no
automatic Quality checks run.

The `check` job runs the same quality checks as `npm run check`, using
`npm run coverage:backend` to report loaded-source and backend coverage from one
test run. It also runs `npm run architecture:check` and `npm run vercel:check`.
See [Quality gates](QUALITY-GATES.md) for report-only targets, artifacts and
local commands. The npm download cache uses `package-lock.json` as its key input.
New PR runs cancel older runs for that PR. Each main and manual run has its own
concurrency group.

The separate **Dependency audit** job runs `npm audit --omit=dev` and a full
`npm audit` with development dependencies included. It reports severity counts
in the summary and stores the npm JSON reports in the `dependency-audit`
artifact. High or critical production findings fail the audit job. Findings in
the full scan are informational, and a failed registry request or invalid report
fails the audit as an execution error. Keep the audit out of the required checks
until its policy is reviewed.

The separate **Frontend E2E** job runs Chromium against the production build
and the development lifecycle fixtures. Browser results are reported separately
from Node tests and coverage.

### Protecting main and verifying deployment

Branch protection and any changes to direct recorder publishing are deferred
to Task 14. Every push to `main` still runs the full workflow.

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
- **Data services** live in `server/`. Routes in `api/` compose the application services and HTTP responses. Leetify transport lives in `server/infrastructure/leetify/`, with response and cache policies in `server/http/`. Keep credentials in Vercel server settings.
- **Application shell** lives in `src/app/`, mounted by `src/main.tsx`. The shell owns navigation effects, the loading and error boundaries, and lazy page selection. `src/routes.ts` provides pure route parsing. Preserve hash URLs and Home as the default.
- **Features** live in `src/features/` alongside legacy views in `src/components/`. Player ratings owns its history, chart, details and stylesheet in `src/features/players/ratings/`. Replay presentation uses `Parallel → ReplayMap → Chalk` in `src/features/replay/`. Keep feature presentation and coordination together. Use `src/components/ui/` and `src/hooks/` only when a truly shared component or hook needs a home.
- **Highlights and round playback** expose their entry components through the `index.ts` in each feature. The highlights browser owns clip filters and selection. The video component owns media events and the autoplay countdown. The replay clock hook owns elapsed time, playback controls and the chain timer. Replay view state owns following and display preferences. Keep deterministic filter and playback transitions in their pure modules and reuse the existing engine under `src/replay/`. Legacy match review, clip cards, collections and live scoreboards remain consumers or collaborators during migration.
- **Requests and browser state** use `src/data/http.ts` for JSON transport, its public-read cache and network retries. `useResource` owns loading, cancellation, stale results, and user-triggered retries. `feeds.ts` loads recent matches and ratings. `team-history.ts` uses the shared public reader with a shorter deadline and owns archive fallback. `use-team-library.ts` owns the persistent browser library.
- **Feature data** stays close to its callers. `src/features/team-room/` exposes the Room entry, uses an uncached request path for session data and commands, and keeps device practice and pure predictions separate. `src/features/matches/` coordinates review sources and recent-list filters alongside the existing forecast. `src/features/players/player-query.ts` gives report and comparison separate response types and request keys.
- **Styling** keeps base tokens in `src/index.css` and shared styles in the ordered imports of `src/main.tsx` and `src/app/App.tsx`. Player profile, match review, replay and highlight styles load with their owners. Check direct entry and cross-route navigation when moving CSS. Route styles can stay loaded after navigation.
- **Matches** shows five scoreboards initially. The round-margin chart uses the latest ten games and opens the selected card even outside the current filters. A row or portrait changes the featured player, while the name opens player stats. Match tools (•••) include odds, availability, session details and additional stats. Compact mode keeps the collapsible match list.
- **Home previews** use build-time summaries of saved match stats and clip manifests. The full lineup defaults to current CS Rating across the whole roster. Trends compare up to eleven consecutive Premier snapshots for a maximum ten-game change and require the latest snapshot to match the current rating. Optional match comparisons and round margins use the latest ten recent feed entries. No separate digest or history request is needed. Full clip metadata loads with features that browse or resolve clips.
- **Replays** use the same parser in the browser worker and Windows recorder. `scripts/replay-competition-plugin.ts` builds aggregate stats for Leaderboards and round evidence for reviews and Map Prep. Full reports and individual motion files load on demand.
- **Publishing** starts with `scripts/steam-sync.mjs`. `scripts/replay-publisher.mjs` stages summaries, motion, video manifests and rendered assets in a dedicated checkout. When adding recorder imports, update the file list in `scripts/install-steam-sync.ps1`. Tests use temporary folders and simulated Git commands.
- **Archives** are generated under `src/data/stat-history/`, `src/replay/published/`, `src/replay/video/`, `public/replay-data/` and `public/highlight-videos/`. Keep old entries to preserve shared links and all-time records.

## Data endpoints

| Request                                    | Response                                                                |
| ------------------------------------------ | ----------------------------------------------------------------------- |
| `/api/matches`                             | Nine recent team games, or up to eighteen with `?limit=18`              |
| `/api/matches?match=<uuid>`                | One team match, including older games available in the upstream history |
| `/api/matches?scope=leaderboards`          | Full available team history for archive and leaderboard updates         |
| `/api/ratings`                             | Roster ratings, recent form and Premier chart histories                 |
| `/api/player?steamId=<id>&view=report`     | Profile summary, map performance and ten recent match details           |
| `/api/player?steamId=<id>&view=comparison` | Form, maps and player-specific match rows for pairing                   |
| `/api/player?steamId=<id>`                 | Original profile and history for older clients                          |

Match scoreboards use the Leetify feed for headshot percentage, personal form, and time to damage. Each scoreboard can be sorted independently, and stars mark the best values on the displayed team. Synced reports add opening duels, clutch wins, and head-to-head records with links to the exact moment of each duel. Leaderboards preserve performance stats and map results across years and Premier seasons.

See the [technical roadmap](./ROADMAP.md) for maintenance, data limits and integration notes. The [audit roadmap](./AUDIT-ROADMAP.md) tracks product and interface follow-ups.

Match odds are retrospective estimates from up to 40 decisive results in the same mode, ending more than 24 hours before the selected result. The calculation weights the same map twice and adds four wins and four losses to reduce extremes. It needs five results. The estimate does not account for opponent strength or roster substitutions.

### Public read performance

The browser shares concurrent reads of the same public match, rating or player URL. Each viewer
can cancel separately. The last cancellation stops the request. Complete reusable results stay in a
40-entry memory cache for 45 seconds, with the original expiry also applied to recent match details.
Partial, empty and no-store results do not populate the cache. A review opened within five minutes of a public feed can show its matching result as provisional during loading or a temporary failure. This never skips a detail request, and excludes no-store and no-cache feeds. A missing match clears the preview. Team Room reads and writes stay separate.

A public read has one 15-second deadline including JSON decoding, backoff and any retry. A fast network
error or eligible 5xx in the first two seconds can retry once after 700 ms. Timeouts, 504s and responses
with Retry-After skip the retry. Leaderboards use one eight-second attempt with a seven-second upstream
limit so saved history remains available during outages.

Recent and single match queries allow 12 seconds for upstream work. Profiles are optional, with at most
three seconds per parallel lookup and at least 1.5 seconds of budget required to start. Empty histories
need no profile. Missing histories or failed/skipped enrichment return the available data with
`X-Nupix-Partial: 1` and a short 30-second CDN lifetime for nonempty matches. Incomplete roster ratings
are no-store. Complete feeds keep the existing CDN policy. A warm function can share concurrent provider
reads with the same credentials, player, operation and timeout. Settled provider requests are discarded.

### History completeness and team results

The leaderboard endpoint keeps its array response. When only part of the roster is available it
returns `X-Nupix-History: partial` even for an empty result. Nonempty partial feeds use a 30-second
CDN lifetime. The browser tracks failed UTC archive months separately from live-feed availability,
shows provisional rankings and offers recovery. Prediction tickets stay pending when missing history
could change the first qualifying game. A full page reload can recover a retired deployment chunk.

A match with two distinct roster members is reviewable even when they played on opposite sides.
A team score requires at least two distinct members on one side and more than on the other.
Individual player scores remain relative to the player's own side.

## Windows highlight recorder

The sync checks every 30 minutes while the Windows user is signed in. It can archive stats while CS2 is open. Capturing first-person video requires Steam to be open and CS2 to be closed. The scheduled launcher runs without a console, and the on-demand action queues work through the same task.

Automatic recording selects first-person highlights from matches completed on or after 12 December 2026 in Oslo. The MP4s preserve the native CS2 HUD, kill feed, and game audio, with team voice chat muted. Published clips and their share URLs stay available.

New scans use the replay odds model to estimate the impact of kills. Ordinary doubles need exceptional speed and precision or a decisive turnaround. Confirmed clutches, 3Ks and utility kills remain eligible independently. Smoke and penetration clips require isolated lethal headshots. A wall clip also needs at least two penetrations. A ninja needs nearby opponents or a late return after leaving a contested site. A friendly flash needs two teammates blinded, no meaningful enemy blind and an enemy kill on a blinded teammate.

Best plays scores impact (30), mechanics (20), difficulty (20), tactics (15), rarity (10) and performance relative to earlier clips (5). Missing odds use a fallback. These estimates cannot establish player intent or fault. Lost advantages are team events shown from the final victim's perspective. The installer copies the rules into the separate Windows runtime. Deploying the website alone does not update an installed recorder.

For a Valve match your Steam account missed, open **Use CS2 share code** on that match from the Windows recorder PC. Paste a teammate’s match code or Steam share link and select **Download and record**. The Windows task downloads the demo with CS Demo Manager once Steam is open and CS2 is closed, and matches Valve’s demo details to the selected Nupix game before publishing. A manually supplied share code can be used for older games while Valve’s download is still available.

### Automatic sync for teammates

On the recorder PC, run the following from the repository while signed in to the Windows account that runs the recorder.

1. For an existing recorder, run `powershell -ExecutionPolicy RemoteSigned -File scripts/install-steam-sync.ps1 -Update` to install the updated sync without changing its schedule.
2. Run `node scripts/manage-steam-teammates.mjs api-key` and enter the recorder owner’s [Steam Web API key](https://steamcommunity.com/dev/apikey) in the masked prompt. The key is needed once for the recorder.
3. Run `node scripts/manage-steam-teammates.mjs invite` and send the printed Nupix URL to a teammate. They select their roster name and copy their game authentication code and latest match token from Steam Support. Nupix encrypts those two codes in their browser and downloads a setup file.
4. Save the teammate’s setup file and run `node scripts/manage-steam-teammates.mjs import "C:\path\to\nupix-steam-setup.json"`. The recorder checks the codes with Steam before enrolling the account. Repeat for any teammates whose matches you want to cover.

The next scheduled check follows each connected account’s Steam history. The recorder asks Valve for match metadata first and downloads a demo only after its players, score and time identify a Nupix team match. It uses the normal publication and recording rules, including the CS2-idle safeguard. Credentials are protected by Windows and stay with the recorder’s account. The website and public repository receive no credentials or setup files.

Run `node scripts/manage-steam-teammates.mjs status` to see each account’s connection state. If Steam asks for a newer starter token, repeat the invite and import with a recent match token. Run `node scripts/manage-steam-teammates.mjs remove <SteamID64>` to disconnect an account from the recorder. A teammate can also revoke their game authentication code in Steam Support.

**Manual recording queue.** Up to ten matches can wait behind the active job, oldest first. Repeat requests do not take another slot. A full queue refuses new jobs without replacing earlier ones. Keep the status window open to start the next job promptly. Otherwise the regular scheduled task picks up one job per run. Steam must be running with CS2 closed. Interrupted active jobs resume first. After a terminal recording error, request the match again. For an approved upgrade, update the idle worker first (`scripts/install-steam-sync.ps1 -Update`), then run `scripts/install-nupix-highlight-launcher.ps1`. Preserve all local request files, which may contain private share codes.

For a fresh setup, install [CS Demo Manager](https://cs-demo-manager.com/docs/installation) and FFmpeg with `ffprobe.exe` in the same directory. Run `scripts/install-steam-sync.ps1` and configure absolute `csdm` and `ffmpeg` executable paths in `%LOCALAPPDATA%\KaHvissReplaySync\capture\settings.json`. Run `scripts/install-nupix-highlight-launcher.ps1` to enable the site's **Record on this PC**, **Record this match**, and **Recorder status** links.

Open **Recorder status** to follow the active match, capture and upload progress, and the link to its published clips. The worker writes its latest result to `%LOCALAPPDATA%\KaHvissReplaySync\last-sync.json`.

### Recorder publishing modes

Direct publication from the dedicated `publisher` checkout remains the default when `KA_HVISS_PUBLISH_MODE` is unset or set to `direct`. The experimental `pull-request` value uses a separate `publisher-pr` checkout. It pushes validated generated commits to the recorder-owned `recorder/publish` branch and opens or updates one draft PR to Nupix `main`. Recorder status reports the local commit, branch push, PR and CI state, and pending deployments separately.

Keep PR mode disabled on the production recorder until Task 14C is complete and the owner approves activation. Future activation requires an updated Node 24+ recorder runtime, Git permission to push the recorder branch, and GitHub CLI (`gh`) on the scheduled-task account's PATH and authenticated to `github.com` with Nupix PR access and Actions read access. The direct mode uses its existing Git authentication.

A failed push retains the local commit. If a push landed but PR creation failed, the next run looks up the corresponding PR before creating one. Failed or unverifiable CI pauses new work before the recorder claims a queued manual request. Preserve both checkouts when investigating local edits, rebase conflicts, unexpected remote commits, or closed unmerged PRs.

For manual merge, independently review the PR and the quality artifacts for its current head, base, and run attempt. An authorized operator may then record that review in `publisher-review.json` in the recorder home directory. Use the values from `recorder-status.json` for `number`, `head`, `base`, `synthetic`, `run`, and `attempt`, plus `"approved": true`. Mark the PR ready through GitHub after review. Recheck the recorder's `ready-for-merge` state and the current base immediately before merging, and use the expected head guard, for example `gh pr merge <number> --repo mariusb03/ka-hviss-esports --squash --match-head-commit <head>`. The operator performs the merge and verifies the final base and review checks.

Before using **either PR mode**, set the numeric recorder ID as the Actions variable documented below. For **automatic merge after approved cutover**, keep PR mode and set `KA_HVISS_RECORDER_AUTO_MERGE=1`. Unset it or use `0` for manual PR mode. Use the existing GitHub CLI recorder account with ordinary repository write access, Contents write for the guarded merge, Pull requests write for the draft transition and Actions read. Verify that neither the CLI nor the Git push credential grants Workflows or Administration write. Keep the Vercel lookup configured. No custom App, additional service, or App credential is required.

| Setting                                                                                    | Approved value                                                                                                                                             |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `KA_HVISS_RECORDER_GITHUB_USER_ID`                                                         | Numeric recorder account ID. Configure the same nonsecret value as a repository Actions variable for both PR modes.                                        |
| `KA_HVISS_RECORDER_RULESET_ID`, `KA_HVISS_RECORDER_DESTINATION_RULESET_ID`                 | Numeric IDs of the two active rulesets.                                                                                                                    |
| `KA_HVISS_RECORDER_RULESET_UPDATED_AT`, `KA_HVISS_RECORDER_DESTINATION_RULESET_UPDATED_AT` | Exact GitHub API `updated_at` strings after the owner checks the rules and bypass lists. If either changes, pause and reverify before updating the values. |

Auto mode requires the three existing CI jobs and `Recorder publication policy` for the current GitHub test merge. It checks the generated Git tree again and rechecks the PR before asking GitHub to squash with the expected head. The owner verifies that recorder access cannot bypass protection or update an alternate target. Native post-merge branch deletion and a single writer are pilot requirements. If GitHub retains or advances the branch, the recorder preserves it and pauses. The workflow trusts the repository maintainers and reviewed CI. It cannot independently attest against a malicious or compromised maintainer. [Task 14C.2 pilot and recovery](ROADMAP.md#task-14c2-activation-and-rollback)

After a verified squash merge, the recorder preserves the old head under `refs/recorder/reconciled/` and uses current `main`. Keep `publisher-publications.json` with both publisher checkouts. It tracks verified merge payloads and outstanding deployments across restarts. Follow the runbook for a retained branch or unexpected commits. [Cutover and rollback runbook](ROADMAP.md#task-14c2-activation-and-rollback)

The opt-in deployment check uses two Vercel GET endpoints. It resolves `nupix.vercel.app` and reads the assigned deployment by ID with Git repository metadata. It confirms the project and GitHub repository, a ready production deployment from `main`, and a stable deployment ID across the existing Git payload and public asset checks. The owner must confirm the alias uses a single production deployment with no rolling release, split routing, redirects, or Microfrontends before enabling this lookup. GitHub deployment statuses, Vercel's latest deployment listing, and asset HTTP responses alone cannot establish the active alias. [Vercel alias API](https://vercel.com/docs/rest-api/aliases/get-an-alias) · [Deployment API](https://vercel.com/docs/rest-api/deployments/get-a-deployment-by-id-or-url) · [Rolling Releases](https://vercel.com/docs/rolling-releases)

For the approved Task 14C.2 pilot, configure the expected `KA_HVISS_VERCEL_PROJECT_ID`, the owning `KA_HVISS_VERCEL_TEAM_ID` if applicable, and an owner-approved existing credential supplied to the recorder process as `KA_HVISS_VERCEL_TOKEN`. Confirm access to both GET endpoints in the owner scope and confirm the actual credential permissions. GET-only requests do not make the token itself read-only. Never enter the token on a command line, put it in capture settings, or include it in status, backups of environment variables, or review receipts. Until the owner supplies approved access, the recorder keeps batches awaiting deployment and the owner can verify the alias in the dashboard.

On the actual recorder, run the preflight under the scheduled-task account, using the executable from the task definition. The default preflight reads local state. Add `--online` during the approved maintenance window for read-only GitHub and Vercel checks.

```powershell
$recorderHome = Join-Path $env:LOCALAPPDATA 'KaHvissReplaySync'
$preflight = Join-Path $recorderHome 'runtime\scripts\recorder-preflight.mjs'
$task = Get-ScheduledTask -TaskName 'Ka Hviss Steam Replay Sync'
$task.Actions | Select-Object Execute, Arguments
$taskNode = Read-Host 'Absolute node.exe path from the task arguments'
& $taskNode $preflight
& $taskNode $preflight --online
```

The preflight reports Node 24+, Git, Python, GitHub CLI, capture executable file presence, local Git operations and tracked commits, pending publication records, and deployment lookup status. Its GitHub result cannot prove successful writes to the recorder branch or creation of a PR. Confirm Steam, actual capture, and both hosted write operations during the controlled pilot. Application development and CI continue to use Node 22.24.0.
