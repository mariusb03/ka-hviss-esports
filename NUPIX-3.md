# Nupix 3.0

## Release sequence

1. Performance and integrity. Benchmark five primary routes, merge and leaderboard work. Check the archive independently against replay metadata, standings, record unlocks, player participation and source score coverage. Preserve unknowns, aliases and live corrections.
2. Foundation. Consolidate shared UI, remove obsolete code, document the boundaries and automate layout checks.
3. Presentation and mobile. Test map and player presentation, motion preferences, navigation, gestures, tables, media and installability.
4. Ranked. Replay the archive before exposing any revised system. Keep the historical record and verify placements, ties, promotion, progression and honors.
5. Personalization. Generate concise, verifiable stories grounded in a player's match history, with honest missing-data behavior.
6. Acceptance. Walk desktop and mobile journeys, review captures and performance, check recovery, run all gates and verify the release.

One reviewed PR carries the phases together. Local tests gate each stage. Hosted quality, dependency, browser and publication checks gate the final merge.

## Phase 1 boundaries

The shell owns route loaders, Home owns its loading footprint, and public history loading retains the HTTP cache's lifetime. The data layer owns deduplication, calendar boundaries and standings. No private response caching, API schema changes or changes to source records. Compare the optimized leaderboard calculation to the previous complete recalculation for every metric and check invalidation against the HTTP tests.

### Phase 1 evidence

- 273 saved games, 841 player rows, 64 matching published reviews. The captured public leaderboard response and archive agree after reconciliation on scores and rating samples. Eleven scores and 49 ratings remain unknown. One Cache demo (2dec34) has four recorded rounds against a five-round score. Treat the demo as partial and keep the recorded result. No score or rating was guessed.
- Added assertions for monthly participation and wins, leaderboard samples, prior rankings, record thresholds, map totals, duplicate aliases and corrections. The date range now uses Oslo like the calendar year filter. The separate Premier season windows keep their exact UTC instants.
- Median ranking and baseline calculation across 50 timed local runs after warmup fell from 1.95 to 0.83 ms. The merge now handles alias bridges and takes about 3 ms, with repeat merges cached by the complete HTTP response identity. Private data, no-store and incomplete history bypass this reuse.
- Local production preview, two concurrent Chrome widths, mock HTTP, elapsed navigation to first content selector. At 390px, Home cold 238 → 257 ms, Matches 341 → 95, Highlights 376 → 124, Roster 334 → 33, Leaderboards 363 → 52, Home warm 49 → 33. At 1440px, Home cold 239 → 303 ms. Initial layout-shift sum without recent input fell from 0.234 to 0.029 and 0.112 to 0.023 respectively. These single-run lab samples are sensitive to load. They are not field performance claims.
- Build, architecture, 30 targeted unit tests and 22 browser checks passed. Independent review caught a multi-alias collision. The bridge test and follow-up review passed.

### Phase 2 boundaries

- Shared buttons, tabs and keyboard outlines live in `src/components/ui/controls.css`. Core variables are in `src/index.css`. Feature styles can adapt layout and size, while theme colors follow the core tokens.
- Leaderboard cards and review round controls now have separate components. The page owns filtering, routing and data loading. Cards own presentation.
- The build keeps the competition module's public exports and generates separate player and round modules. Player-only views no longer need to download the round evidence. The main chunks measured 386.57 and 216.32 kB before compression. No warning thresholds changed.
- Two unreferenced source images are preserved in `design/originals` outside the public output. The logo, player masks and active artwork remain in place.
- `e2e/layout.pw.ts` checks key content, horizontal overflow and portrait loading on eight routes at four widths. Use the existing browser suite with its network isolation. No OS-specific pixel baselines are required.

## 3 · Mobile and atmosphere
Home results and player profiles support directional swipes with alternative controls. Added match lighting, standout kill treatment, sticky data, loading and empty states, installation icon and shortcuts, native fullscreen with Cinema fallback. 22 browser checks passed. Independent review suggested isolating WebKit fallback in the refusal test, included for final regression.

## 4 · Ranked calibration

Ran `node scripts/simulate-ranked.mjs` before UI integration. Across 273 archive matches, 253 eligible games in six Oslo months, the 3/5/10 placement cutoffs placed 35/33/23 of 39 active player-months. Ten excluded an entire month. Chose five rated appearances with five neutral games to temper small samples. At five, two months had no shared leader with the RP ladder. Separate Skill MVP (ties included) protects historical titles. This is an explanatory index, not predictive matchmaking. Career RP totals positive deltas only, peak compares division first and charts show played months. Independent review clear. Renamed the chart file after TypeScript detected a path collision. Build, 13 unit/archive and 17 browser checks passed.

## 5 · Personal stories

Shared MapRun uses the selected match and up to five strictly earlier scored appearances on that map and mode. It links to evidence and rejects uncertain sides. Independent review caught a missing score projection on Home. The fix uses the same feed orientation as the headline, excludes archived aliases and draws earlier games from merged history. Two unit tests, 34 browser checks and three focused browser reruns passed including conflicting current score evidence. Review cleared.
