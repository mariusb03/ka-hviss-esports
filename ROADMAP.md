# Nupix development log

Resume here after an interruption. Inspect git status, git log and AGENTS.md, then start with the first unchecked item. Preserve automated archive updates and the existing routes. NUPIX-PLAN.md covers the previous release. Update this file at each checkpoint with evidence and outstanding dependencies. Never publish credentials, private Steam state or raw demos.

## Delivery sequence

1. [~] Reliability. Reconcile recent feed, permanent archive, alias IDs, replay files and published clips. Surface gaps, retry paths and recording progress. Inspect the installed teammate worker and failure handling. Cache successful reads, recover transient failures and keep computations outside UI. Verify a missed match and a known ready match. Keep CS2 undisturbed.
2. [x] Performance and chemistry. Derive impact, opening success, clutches, trade rate, economy, consistency, close games, side splits and round swings. Compare duos, with/without, lineup and map splits, directional trades and friendly damage. Show samples and handle incomplete evidence. Test ties, missing data, aliases and small samples.
3. [~] Studio. Weekly clip nominations and shared voting, Hall of Shame, player collections, clip frames, slow motion, vertical export and automatic monthly montage. Check playback volume, downloads and fallback for limited browsers. Require durable storage and abuse controls for shared votes.
4. [x] Personal dashboard. Opt-in local identity, form, Premier history, highlights, challenges, strengths and personal baseline. Verify switching and clearing. Evaluate Steam sign-in and synced preferences separately from demo credentials.
5. [x] Map analytics. Lazy load replay evidence for kills, deaths, positions, routes, site frequency and outcomes, utility, team/player selection and Nuke floors. Check coordinate alignment, sample counts and missing maps.
6. [x] Progression. Evidence-based XP, levels, seasonal cards, titles, borders, weekly challenges, unlock animation, ceremony, record links and measured rarity. Check period boundaries, duplicate visits and reduced motion.
7. [x] Wrapped. Monthly and annual slides for highs/lows, teammate, map, comeback, fun and standout clips, play style and shareable cards. Test sparse periods, ties and sharing.
8. [ ] Release. Run npm run check, desktop and phone flows, commit and push main, verify GitHub checks and https://nupix.vercel.app. Record limitations and concrete next actions.

## Checkpoint log

Starting revision bb06b1d. Existing favorites and volume are local. Archive and shared replay coverage differ. Never infer a failed recording from missing clips alone. Use stable player IDs and explicit denominators.

### Hub implementation checkpoint
The hub lives at #hub with ?tab=chemistry, maps, replays, studio and wrapped. Domain logic is in src/data/hub.ts and src/replay/competition.ts. The Vite plugin computes demo evidence at build time. 152 tests passed. Desktop and phone checks covered selection persistence, map layers, Nuke floor, replay filters, recap download and studio. Chrome exported an actual seven-clip monthly montage (1280×720 WebM with Opus) and vertical clip (720×1280 with Opus). No test media belongs in Git.

- 1 [~] Archive reconciliation, recent API cache and retry, PC queue/status links and recording actions implemented. Real queue data stays on the host. Verify the next eligible teammate demo end to end when one arrives. Missing history before the initial token still requires a code. Check the installed match-events.ts hash against the repo before updating it after recording.
- 2 Uses observed Leetify ratings for impact, ADR standard deviation for consistency, close game win rates and clutch wins for swings. Trades count living teammates, with no assumption about proximity. Previous demos cannot attribute nonzero friendly damage to specific victims.
- 3 [~] Weekly nominations use the latest week with clips. Vote codes import into a single device tally. A hosted, authenticated tally and synced preferences need a Nupix database and identity provider. No unrelated Supabase project was used. Export is generated on request and requires browser media recording support.
- 4–7 Local player preferences, monthly and yearly summaries, team or individual heatmaps over up to three demos, awards and seasonal levels shipped in the hub. Utilities are both teams combined. Weekly challenges use UTC. No Steam account is required. Revisit synchronized Steam sign-in only with dedicated storage and a host callback.
- 8 Next verify final built bundle and production routes at 375 and 1366 pixels, status checks, and clean main. Resume with git log --oneline -5 and git status -sb.
