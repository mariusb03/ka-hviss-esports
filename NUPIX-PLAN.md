# Nupix visual release

Base 178a250 on main. Resume by reading this file, AGENTS.md and git status, then run npm run check. Keep the existing routes, domain helpers, archive, pipelines and recorder intact. Commit and push each verified batch. Review the deployed site after publishing.

## Delivery sequence
- [x] A. Shared interaction layer. Opt-in sound, motion-safe route transitions, navigation, logo, loading skeletons, metric explanations, animated values, seasonal palettes, ambient effects and team surprise. Keep keyboard focus, reduced motion and direct URLs working.
- [x] B. Team identity. Use existing eight portraits, map photos and the recent feed for the home banner, activity, streak and weekly honors. Offer collectible cards alongside the detailed roster. Profiles get radar, role, map and teammate context, career records and achievements. Show rarity and evidence, persist seen unlocks locally.
- [x] C. Competition. Add result reveals, round momentum, individual awards, rating feedback, comparison score, rivalry history and winner reveal. Build podiums, gaps, movement and all-time records from the same ranked inputs. Respect ties and missing values.
- [x] D. Viewing. Featured weekly highlight, player thumbnails, mute-on-hover previews, reverse theme, cinema, reactions and cancellable countdown. Extend existing replay controls with player health, clutch, round transitions and event context. Preserve timing and fullscreen behavior.
- [x] E. QA and deployment. Test domain edge cases, formatting, types, lint, build and browser interactions at mobile and desktop widths. Verify production assets, GitHub checks and a clean branch. Record any outstanding gaps here.

## Evidence rules
Use actual roster IDs and dates. Distinguish recent sample, archive and demo coverage. Only award events supported by the available data. A lost round alone cannot establish a 1 HP duel, a flawless ace or a site defense. Document unavailable fields and never invent unlocks. Keep automatic audio off, avoid reloading clips or fetching all demos on the homepage. Use local browser preferences only for personalization. Do not modify generated team records or publish private data.

A/B checkpoint. 143 tests and local desktop/mobile flows passed. Themes and sounds live in the footer. Trophy history uses Leetify, archived Nupix matches and published clips. Continue with C.

## Follow-up release • 14 December 2026
1. [x] Replace the navigation morph with a stable underline. Check deep links, keyboard and reduced motion.
2. [x] Home hover/focus player previews and a compact roster shortcut without duplicated photos.
3. [x] Center collectible rows, add stats, accessible flipping and rear poses from output/Nupix-360. Keep a separate profile action.
4. [x] Use masked half-body portraits in roster and player reports.
5. [x] Give achievements criteria, meaningful progress, context and a distinction between missing data and locked goals.
6. [x] Add useful stats and replay availability to collapsed match rows.
7. [x] Device-local favorites with a filter, fix highlight whitespace and verify queue height on desktop/mobile. Keep volume and mute.
8. [x] Diagnose the actual Windows teammate sync, history cursor, downloads and publishing. Keep credentials private and distinguish unconnected accounts, unavailable demos and parser failures.
9. [x] Totals versus per-match rankings. Use recorded matches per stat, retain rates, handle ties and period filters.
10. [x] KAST for match and player. Count a round once for kill, assist, survival or traded death. Use verified round samples, expose denominator and exclude incomplete demos.
11. [x] Inspect and import eight Downloads/* MVP.mp4 files, select by round MVP count among Nupix players, handle ties/unknown counts and avoid autoplay downloads.

Verify with npm run check, browser flows, GitHub checks and live deployment. Never commit local sync state or raw demos.

C/D checkpoint. 145 tests passed. Desktop and phone flows passed including stored mute and volume after reload. A nine-round Mirage demo yielded 272 health samples. Follow-up checkpoint. 147 tests passed, production build and local desktop/phone flows passed. Verify deployment status and repeat the browser checks on production after push.

Replay coverage. All six matches found via Toonga were published. Earlier Inferno predates the starting code and needs an older code while the demo is available. The installed worker was backed up and updated. New missing URLs retry hourly for up to two days. Next live test requires a new eligible match after CS2 closes. Do not start the game or expose teammate credentials.

Favorites and volume are browser-local. The queue height is bounded. No giant gap reproduced at 1366 or 375px. KAST uses complete replay samples and round-weighted totals. MVP films use round awards, include ties and only download on request.
