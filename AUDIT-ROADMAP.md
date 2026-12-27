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
- [ ] Comparison 11/12/20: 5/10/20/50, map and side filters, sample thresholds, radar plus table, labeled Premier lines and keyboard access. Shared record, solo baseline, assists, trades, maps and clips.
- [ ] Hub 14/21/22: dashboard, default-player onboarding, unified season, new reports and personal records, goals and team achievements.

## 6. Distinctive features and sign-off
- [ ] Session movie, selectable personal showreels and season video recap using existing clips. Keep recorder automation compatible.
- [ ] Weekly challenges, rivalries and opponent history, map history, share cards, prediction competitions, custom banners, opt-in Discord summaries and installable app polish.
- [ ] Accessibility: five themes, motion, keyboard, chart alternatives, touch sizes, contrast, sticky focus and zoom. Test 320/375/430/768/1280 and 200%. Add screenshot and data regression tests, offline/error states, performance measurement and deferred expensive work.

Each release: inspect diff, Node 22.24 checks, architecture and coverage, responsive browser QA, independent review, commit/push PR, verify checks and deployment before marking done. Never fabricate absent data or publish credentials. Record any remaining gaps here.
