# Nupix • December 16 audit delivery

Goal: move all 23 audited views toward top quality. Keep the eight-player identity, visible scoreboards, match-only viewer, scroll memory and side arrows. Source evidence lives in the project workspace under Nupix-audit/Report.html. No private screenshots in this repo.

Resume by checking this file, git status, the active PR and CI. Mark only verified items complete. Work in order, with a reviewed release for each coherent increment.
See [ROADMAP.md](ROADMAP.md) for technical validation, recorder and infrastructure follow-ups.

## Recurring visual review

For every user-facing change, compare the same route and fixture before and after the edit.
Run `npm run build` followed by `npm run test:e2e -- --grep "visual review"`. Open
`npx playwright show-report` and review both screenshots per route. Save the baseline report
outside the checkout before the next run. Use mocked feeds only.

1. Check Home, roster, rankings, highlights and replay at desktop and phone sizes. Include the
   changed view if it is outside this set. Inspect long names, missing scores and sparse histories.
2. Verify the first action, focus order, readable text, artwork crop and consistent spacing. Look
   for clipped content, duplicated controls and collisions with sticky navigation.
3. Fix the largest issue, recapture at the same viewport and compare again. Record remaining
   differences and why they matter. Repeat until the affected journeys are clear and operable.
4. Run the full suite before publishing. The geometry assertions catch common regressions.
   Screenshot review still requires visual judgment.

## Phase 2 UX and UI revision

The Phase 2 build keeps existing routes and saved preferences. Compare against the three
approved concepts using fixture data and real replay media. Keep gallery captures out of Git.

- [x] Give Home, Matches, Highlights, Roster and Team persistent navigation. Keep search and
  direct access to Leaderboards. Link comparison and standings from the roster.
- [x] Lead the default Home layout with the latest result, participating roster members, a direct
  review action and a recorded moment when available. Keep the full lineup and customization.
- [x] Show the active replay floor with the round event feed, playback controls and exact clip links.
  Keep both floors available. Remove the feed and POV shortcut while hiding round results.
- [x] Prioritize mobile video, sharing, saving and the return to 2D. Keep filters and the scoped queue.
- [x] Update match rows, profiles, comparison, ranking controls, roster and the Team room composer.
  Keep history completeness, device practice and authentication distinct.
- [x] Cover phone, landscape, desktop, reduced motion, keyboard search, deep links, clip sharing,
  replay layout and empty feeds in browser tests.
- [ ] Follow up with user testing on physical phones and a full accessibility audit across themes.
  Investigate frame-accurate replay-to-video handoff for clips with edited segments.

## Delivery log

- PR #28 verified on main and Vercel. Scores come from archive IDs at build time. Six older replay summaries lack matchStats. The desk links each one. Invite copy and owner help are available. Recorder state integration remains open.
- Browsing increment: search, date grouping, story tags, column presets, pin and compact preferences, home counters and pulse, pause memory and form previews. Remaining: richer digest, record badges, freshness, self/squad insights and further phone tuning.

- PR #29 merged after syncing recorder and historical clip changes. All 43 browser cases and 281 Node tests passed on the integrated tree.
- Replay increment: step captured samples, independent floor zoom and pan, local PNG export, timestamp sharing, saved display settings and hidden results during map playback. At 375px, one floor plus controls uses 561px instead of 934px for stacked floors. Keep both floors selectable. Remaining work includes landscape, dense labels, deeper timeline and evidence metrics.

- PR #29 verified on main and production at desktop and phone widths. PR #36 merged after independent review and 44 browser cases. Confirm production separately.
- Round evidence increment: pistol, anti-eco, estimated force, post-plant, CT after plant including saves and recovery samples link to replay. HP changes are sampled, not a complete hit log. The economy drawer uses the recorded freeze-time snapshot because exact purchase times are unavailable. Remaining: survival, untraded deaths, pre-contact damage, lost gear and individual evidence.

- PR #36 verified on main and production, including both floors in PNG export and single-floor phone layout. PR #37 merged. Player evidence adds side splits, survival, sampled health before the first enemy kill and untraded deaths with starting gear. Exact dropped items and first contact cannot be inferred from this data.

## 1. Trust
- [x] Where the archive establishes the roster side, label clips with the verified Nupix score. Tests cover wins, losses, draws, overtime, aliases and ambiguous results.
- [x] Show final values immediately. Explain 6 plays + 3 reverse, coverage counts, podium samples and comparison windows. Trace unmatched demos.
- [ ] Separate playable, parsed, waiting, download, recording, upload, failed and historical states with actionable next steps and private Steam invite help.

## 2. Navigation and density
- [ ] Home 01: preserve lineup and latest-first form, clickable counters, latest result, hover/focus results, pause memory, freshness, personalized digest, team pulse and daily hero.
- [ ] Matches 02/15: persistent compact/detail, smaller hero, session/date grouping, search and quick filters, selectable columns and pinned self, compact phone groups. Badges for close games, comeback, blown lead, stomp, upset, overtime, stack and records.
- [ ] Review 03–05: smaller secondary headers, demo actions beside date, side splits, form baseline and sample, sticky player selection, units, tooltips, trends, duel picker and direct duel score.
- [ ] Roster 09/18: single display menu and comparison mode, sorting, favorites, trends, activity, career high, customizable role, partner, map, level and clips.
- [ ] Rankings 13/19: compact period controls, advanced filters, favorite and remembered groups, rank movement, sources and minimum samples. Add fair competitive, teamwork and reverse categories with explicit eligibility.

## 3. Replay and insights
- [ ] Verify label collisions on dense rounds and phone landscape. The sticky dock already contains transport and scrub controls, with event stepping in the page.
- [ ] Replay 06/16: map-first fit, compact persistent transport and toggles, economy and event drawers, fullscreen, spoiler mode, frame stepping, pan/zoom/reset, trails, follow, labels and interpolation.
- [ ] Seekable event, damage, economy, probability and purchase timeline, bookmarks, timestamp links, round comparison and share image.
- [ ] Verified pistol, opening, advantage, anti-eco, force, plant, retake, survival, pre-contact damage, untraded death and lost gear stats. Three pivotal rounds and team/player reports with evidence links, throws and comebacks.

## 4. Video
- [x] Restore the selected clip and queue position when returning from match review. Historical shared clips also remain available in saved favorites.
- [ ] Display clip runtimes when reliable timing data exists.
- [ ] Highlights 07/08/17/23: streamlined library, modes and active filters by queue, compact share and favorite, duration and type, better posters, progress, recently watched and unseen, keyboard controls, persistent speed and safe playback resume.
- [ ] Best play per match, qualification explanation, impact ranking, battles and team votes with deduplication.

## 5. Personalization
- [ ] Check Home touch previews, rear portrait alignment, rating picker search and map recommendation confidence. The comparison radar shares a scale for CT/T positions, kills and deaths, with utility and routes combined.
- [ ] Profile 10: overview, performance, maps, highlights, career and awards. Distinguish play style/title, next unlock, weekly progress, strengths and coaching backed by replay moments.
- [ ] Tiered permanent and seasonal achievements with progress, earned dates, links, roster rarity and three showcased badges. Cover all ten audit milestone ideas using verified samples.
- Premier history branch `feature/audit-rating-explorer` consolidates picker controls, separates endpoint labels and supports keyboard match inspection, period-specific ratings and missing-player notices. Verify pair changes, small screens and publication before sign-off.
- [ ] Comparison 11/12/20: 5/10/20/50, map and side filters, sample thresholds, radar plus table, labeled Premier lines and keyboard access. Shared record, solo baseline, assists, trades, maps and clips.
- [ ] Hub 14/21/22: dashboard, default-player onboarding, unified season, new reports and personal records, goals and team achievements.

## 6. Distinctive features and sign-off
- [ ] Session movie, selectable personal showreels and season video recap using existing clips. Keep recorder automation compatible.
- [ ] Weekly challenges, rivalries and opponent history, map history, share cards, prediction competitions, custom banners, opt-in Discord summaries and installable app polish.
- [ ] Accessibility: five themes, motion, keyboard, chart alternatives, touch sizes, contrast, sticky focus and zoom. Test 320/375/430/768/1280 and 200%. Add screenshot and data regression tests, offline/error states, performance measurement and deferred expensive work.

Each release: inspect diff, Node 22.24 checks, architecture and coverage, responsive browser QA, independent review, commit/push PR, verify checks and deployment before marking done. Never fabricate absent data or publish credentials. Record any remaining gaps here.

## Ongoing goal · Make Nupix feel like the squad

A visitor should recognize the players, read the result and reach the next useful action without hunting. Use portraits and bright print graphics for identity. Keep tables, timelines and maps quiet.

### P0 · Protect the paths before release

- [x] Walk desktop and phone from Home to review and replay. Search Matches for Mirage. Open the featured clip and jump to the exact 11.141 s replay position. Open Brotato’s report, rankings, team hub and heatmaps. Verify a private practice draft makes no team write.
- [x] Replace repeated Home previews with result, form, moment and a short directory. Make detailed analysis optional. Keep full stats reachable alongside portrait cards.
- [ ] Validate score, map, date and player identity against one consistent feed across every screen. Check unknown results, missing photos and long names. The mockups mix fixture data and archived media.
- [ ] Check keyboard focus, screen reader names, contrast in every theme, 200% zoom, reduced motion, sticky controls and phone safe areas. Test 320, 390, 768 and 1440 px with slow, offline and empty data.
- [ ] Test with a teammate and a first-time visitor. Ask each to find the latest result, open its replay and compare two players unprompted. Record wrong turns and missed controls.

### P1 · Matchday and players
- [ ] **Home** — Lead with the map, score and one review link. Keep the moment beside recent results. Test long map names and missing photos.
- [ ] **Squad** — Keep two portraits per phone row and four on desktop. Consolidate secondary modes and compare actions. Test all eight names.
- [ ] **Player report** — Keep the rating, trend and recent sample together. Open clips and career on demand. Explain missing values.
- [ ] **Matches** — Prioritize search and the latest result. Move forecasts into match detail and keep active filters visible after returning.
- [ ] **Filtered matches** — Keep the query visible. Show the result count, a clear action and the previous scroll position on return.
- [ ] **Match overview** — Keep score and scoreboard first. Make the player column sticky and label the sideways scroll affordance.
- [ ] **Player stats** — Use the selected portrait as the anchor. Show the team median beside each key measure and disclose the sample.
- [ ] **Head to head** — Give opponents a consistent initials fallback. Label sides and show the duel count beside the split.
- [ ] **2D replay** — Keep play and scrub controls within reach. Defer overlays to a drawer and preserve the exact timestamp when switching media.

### P2 · Video, analysis and setup

- [ ] **Match clips** — Keep the match filter pinned. Reduce the header to round, player and return to replay.
- [ ] **Highlights** — Keep video first and recording help collapsed. Use a portrait beside the player and consolidate secondary share actions.
- [ ] **Shared moment** — Show round, map, player and result together. Verify copy, back and 2D jump for shared links.
- [ ] **Reverse highlights** — Name the player on the receiving end and use an explicit perspective badge alongside the result.
- [ ] **Favorites** — Show how to save a clip with one example and one browse action. Explain device storage.
- [ ] **Collections** — Show an example cover, duration and clip count. Test reorder, sharing and unavailable media.
- [ ] **Premier history** — Label current values on the lines. Add a date range and a keyboard-readable table.
- [ ] **Compare players** — Keep both portraits and names visible. Show deltas, dates and sample size without relying on color.
- [ ] **Leaderboards** — Start on Performance. Keep all categories accessible. Explain minimum games and retain filters across tabs.
- [ ] **Map prep** — Lead with recent results by side and sample size. Pair a weak side with a relevant replay.
- [ ] **Import demo** — State local processing limits and add clear progress, cancellation and invalid-file recovery.
- [ ] **Steam setup** — Separate getting an invite from connecting. Explain permissions and keep sensitive codes out of previews.

### P3 · Team and private tools

- [ ] **My season** — Keep the selected player visible. Collapse XP rules and challenges. Combine account and progress filters.
- [ ] **Weekly magazine** — Feature a player of the week with the relevant clip. Keep one headline and link to the supporting matches.
- [ ] **Season awards** — Pair winners with one stat and a qualification rule. Link each portrait to its report.
- [ ] **Wrapped** — Start with a full slide. Move export to the end and keep motion optional.
- [ ] **Chemistry** — Add paired portraits and minimum games. Compare against each player’s baseline and mark small samples.
- [ ] **Heatmaps** — Keep the map, floor, legend and sample count together. Add a text summary and filter reset.
- [ ] **Nupix TV** — Offer a focused viewing mode with a single next-up card and obvious autoplay controls.
- [ ] **Studio** — Separate picking a clip, previewing and exporting. Keep the selected player and output format visible.
- [ ] **Replay desk** — Default to a searchable list. Distinguish ready, partial and unavailable replays in words.
- [ ] **Team room · private preview** — Keep this route off public navigation. Distinguish drafts from sent messages and verify access separately before any release.

### Repeat for each visual PR

- [ ] Capture the same desktop and phone fixtures before and after. Review portrait crops, legibility, horizontal scrolling, tap areas, layout shifts and replay frame rate.
- [ ] Verify direct entry, navigation, Back, saved settings, offline recovery and no accidental writes. Compare initial page heights only with identical fixtures. Reject shorter screens if a task or key statistic becomes harder to find.
- [ ] Attach the captures and test results to the review. Keep private features gated. Recheck with real users after release.
