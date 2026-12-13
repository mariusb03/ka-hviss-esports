# Nupix

Nupix is a CS2 team site for match scoreboards, roster comparisons, 2D replay reviews, first-person highlights, and all-time leaderboards.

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

## Development

Use `npm run dev` for Vite and `npm run check` before publishing. The Windows recorder requires Node.js 24 or newer.

- `api/` serves normalized Leetify match and roster data through Vercel.
- `src/components/` contains the views. The team-wide Highlights page and every match gallery share the same viewer.
- `shared/players.ts` defines the active roster and Steam ID lookup for the API, frontend, and recorder.
- `src/data/` re-exports the roster and defines the match archive, statistics, and leaderboard periods. Leaderboards keep archived matches after they leave the recent feed.
- `src/replay/` parses demos, models playback, selects highlight candidates, and reads published clip manifests. `public/replay-data/` and `public/highlight-videos/` hold the corresponding web assets.
- `scripts/` contains the Windows sync, capture and publishing tools.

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
