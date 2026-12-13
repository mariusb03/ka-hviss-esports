# Nupix

Nupix is a CS2 team site for match scoreboards, roster comparisons, 2D replay reviews, first-person highlights, and all-time leaderboards.

## Development

Use Node.js 24 or newer. Run `npm ci` to install dependencies, `npm run dev` for Vite, and `npm run lint`, `npm test` and `npm run build` before publishing.

- `api/` serves normalized Leetify match and roster data through Vercel.
- `src/components/` contains the views. The team-wide Highlights page and every match gallery share the same viewer.
- `src/data/` defines the roster, match archive, statistics, and leaderboard periods. Leaderboards keep archived matches after they leave the recent feed.
- `src/replay/` parses demos, models playback, selects highlight candidates, and reads published clip manifests. `public/replay-data/` and `public/highlight-videos/` hold the corresponding web assets.
- `scripts/` contains the Windows sync, capture and publishing tools.

Match scoreboards use the Leetify feed for headshot percentage, personal form, and time to damage. Each scoreboard can be sorted independently, and stars mark the best values on the displayed team. Synced reports add opening duels, clutch wins, and head-to-head records with links to the exact moment of each duel. Leaderboards preserve performance stats and map results across years and Premier seasons.

See the [site audit and improvement plan](./NUPIX-IMPROVEMENT-PLAN.md) for verification checkpoints and data coverage.

## Windows highlight recorder

The sync checks every 30 minutes while the Windows user is signed in. It can archive stats while CS2 is open. Capturing first-person video requires Steam to be open and CS2 to be closed. The scheduled launcher runs without a console, and the on-demand action queues work through the same task.

Automatic recording selects first-person highlights from matches completed on or after 12 December 2026 in Oslo. The MP4s preserve the native CS2 HUD, kill feed, and game audio, with team voice chat muted. Published clips and their share URLs stay available.

For a Valve match your Steam account missed, open **Use CS2 share code** on that match from the Windows recorder PC. Paste a teammate’s match code or Steam share link and select **Download and record**. The Windows task downloads the demo with CS Demo Manager once Steam is open and CS2 is closed, and matches Valve’s demo details to the selected Nupix game before publishing. A manually supplied share code can be used for older games while Valve’s download is still available.

For a fresh setup, install [CS Demo Manager](https://cs-demo-manager.com/docs/installation) and FFmpeg with `ffprobe.exe` in the same directory. Run `scripts/install-steam-sync.ps1` and configure absolute `csdm` and `ffmpeg` executable paths in `%LOCALAPPDATA%\KaHvissReplaySync\capture\settings.json`. Run `scripts/install-nupix-highlight-launcher.ps1` to enable the site's **Record on this PC**, **Record this match**, and **Recorder status** links.

Open **Recorder status** to follow the active match, capture and upload progress, and the link to its published clips. The worker writes its latest result to `%LOCALAPPDATA%\KaHvissReplaySync\last-sync.json`.
