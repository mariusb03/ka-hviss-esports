# Nupix site audit and improvement plan

## Resume here

- Baseline is Git commit `9522924` on `main`. Production is [nupix.vercel.app](https://nupix.vercel.app/).
- The planned audit and two improvement passes are complete. Use the checks below when adding new views or data sources.
- The 13–11 Anubis replay is a useful pending-demo test case. Its recording test still needs a teammate’s Steam share code.
- Publish verified changes in focused commits. Record the last verified commit and the next unchecked item below after each pass.

## Plan

1. Walk the existing site on desktop and at phone width. Start with the Matches list, open a recent review with a demo and one without it, then visit each replay tab, the highlight library and an old shared clip, the roster and a player profile, player comparison and shared matches, leaderboards, and the demo import. Check navigation, page titles and focus, filter retention, empty and loading states, keyboard controls, mobile overflow, and clarity of recorder actions. Exercise reversible actions using real public data.
2. Check available data against official Leetify, Steam or Valve, and FACEIT documentation and Nupix’s live payloads. Assess additional statistics for usefulness and coverage. Reuse data the site already receives or publishes when possible. Record what is unavailable or would require a third-party account, key, or teammate participation.
3. Fix broken or confusing journeys first, then add the most useful missing information where someone would look for it. Keep the match list quick to scan, use the review for match-specific detail, keep individual progress on the roster, and keep aggregates on the leaderboards.
4. Repeat the original journeys after each change. Simplify or move anything that adds friction. Run lint, tests, and the production build. Commit, push, and verify real routes on production before recording a pass as complete.
5. Stop when every listed journey has been checked and remaining ideas depend on a preference, external access, or data that cannot be verified. Record those items with their specific dependencies.

## Coverage

| Area | Baseline and remaining work |
| --- | --- |
| Navigation and footer | Matches intentionally opens the team landing page. The footer’s Back to top link incorrectly sends visitors there from other pages. Fix and check keyboard focus. |
| Matches list and scoreboards | On production, filtering to Nuke with replays and returning from a review resets both filters. Retain them and add filters for teammate and result. Keep the original summary columns. |
| Match overview, player stats, round history | The pending Anubis review has four known teammates. The synced Dust2 review provides round results and duel events suitable for a head-to-head report with replay links. |
| 2D playback, economy, utility and map floors | The Dust2 economy and event log work. Nuke has both floor controls. Published replay transport is 28px high at phone width because styled controls were scoped to demo import. Bring replay content higher and style transport consistently. |
| Highlights, reverse clips, filtering and share links | Reverse mode and an older individual MP4 link work. Check whether a player or match selection leaves impossible filter combinations and whether unavailable media has a clear recovery. |
| Roster, profiles, and player comparison | Live roster, Brotato profile, Toonga/evgiS comparison and their shared rows load. Unsynced shared matches lack the Review match action despite review being available. Check best highlights and the rating-history view after changes. |
| Leaderboards and permanent stat history | All-time and year filters load. The first viewport emphasizes grenade volume. Add a dedicated group for directly measured competitive stats and count the samples used. |
| Demo import and Windows recorder handoff | The file picker and folder entry are discoverable. The missing-demo page offers no share-code or recorder action. Move recovery into that state as well. A real Anubis recording still depends on a teammate’s code. |
| API coverage and added statistics | Measured 60 player rows across 18 recent Premier matches. All provided ADR, rounds survived, side ratings, multikill counts and trade opportunities. [Leetify API docs](https://api-public-docs.cs-prod.leetify.com/) and its [breakdown guide](https://leetify.com/blog/rating-breakdown/) support useful specific measures. Demo duels and round links can use existing [CS2 parser](https://github.com/osztenkurden/cs2parser) output. |

## Checkpoints

| Pass | Verified commit and notes |
| --- | --- |
| Planning | Plan created from the production baseline. Next action is the live walkthrough and API evidence check. |
| Baseline | Captured desktop Matches, match review, replay, comparison and leaderboards, and phone-width replay in the in-app browser. Checked the routes above. FACEIT has a separate keyed [Data API](https://docs.faceit.com/api/data/) and none of the 18 sampled Nupix games are FACEIT. [Valve match sharing](https://leetify.com/blog/share-codes/) still needs access to a match code for games absent from the recorder’s Steam history. |
| Implementation | Retained match filters during navigation and added player and result filters. Added Head to head and time links, restyled replay controls on phones, brought the share-code form into the pending replay state, and made shared comparison rows open match reviews. Added four performance leaderboards and backfilled their history from the existing public feed. Highlight filters retain valid selections and the player offers a retry on media errors. Next action is verification following deployment. |
| First production recheck | `043b643` verified. An observed Dust2 duel opened at its exact timestamp, next round reset to zero, and the five phone-width transport buttons measured at least 44 px. Verified filtered return navigation, pending Anubis share-code recovery, old clip URL, profile, comparison links, and leaderboard period controls. The Windows archive was updated to retain the performance fields. |
| Second pass | Added a keyboard-readable Premier ratings table and calculated chart deltas from unfiltered history so the first visible match still has its previous rating. Added a team map table to Leaderboards with coverage and sorting. Next action is production verification and backfill of map results from the updated history endpoint. |
| Second production recheck | `36a5d13` verified. Opened the rating table with the keyboard, checked player and period filtering, and confirmed that the maps table sorted and stayed inside its scroll area at phone width. Rechecked the Nuke lower floor and the old individual clip URL. The production feed returned 211 scored maps out of 222 archived matches. Saved all 211 map results in the archive and updated the Windows runtime to retain new results. |

## Limits and resume points

- The 13–11 Anubis download and recording still need a teammate’s valid CS2 share code and an idle CS2 session. No live recording was started during the audit. The pending state and local recorder handoff were checked without launching CS2.
- The 11 older archived games with no map result in the current Leetify feed still count for the stats they have. The map table reports this coverage.
- Exact proprietary per-match Aim and Utility ratings were not exposed in the sampled public feed. Nupix uses observed accuracy, reaction time, utility, and round metrics.
- A separate FACEIT integration would need a developer key and a decision about mixing FACEIT matches with the current Nupix history. The sampled team feed was entirely Valve Premier.
