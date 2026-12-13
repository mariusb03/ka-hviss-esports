# Nupix match review, 2D replay, and highlights

## Resume point

- Baseline is `cb03d9d` on `main`. Production is [Nupix](https://nupix.vercel.app/). Earlier site-wide work is recorded in [the audit plan](NUPIX-IMPROVEMENT-PLAN.md).
- The match review, replay, and Highlights website changes have shipped and been verified. For recorder work, resume with the live-capture check below. For replay data upgrades, start with the parser and format compatibility check.
- Use Dust2 13–1 (`71412353-2751-4e71-bd3d-fb19649602a2`) for a complete replay and clips, Anubis 13–11 (`6c9e5f8d-c9c8-4da8-94ec-ddff8cc2173c`) for the four-member roster and missing-demo state, a synced Nuke match for upper and lower floors, and `#highlights/bcfd001b-c45a-418c-b3d1-e1660a8b76dd/14-22359` for a previously published share link.

## 1. Match review and 2D replay

### Match review

- [x] In Player stats and Head to head, replace the player dropdown with directly clickable name buttons. Order Nupix first, keep every recorded player available, show which player is selected, and make the whole row usable on a phone and with the keyboard. Keep existing links that preselect a player. Player stats shows every player with match data. Head to head also shows demo lineup members with no recorded duels.
- [x] Keep only verified Nupix roster members in the Overview scoreboard, standout cards, and the comparisons beneath it. Use Steam IDs for membership and keep both teams in the replay.
- [x] Add two compact comparison tables beneath the main scoreboard. Aim shows spotted accuracy, time to damage and counter-strafing. Round impact shows rounds survived, flash assists, opening duels and clutch wins. Zeroes are retained and missing values show as dashes.

### Replay

- [x] Build a W/L round rail, keep previous and next round and the existing 5- and 15-second steps, and mark kills and bomb events on the clickable round timeline. Direct round and timestamp links still work.
- [x] Put the map and live players together. Show side, alive status, kills and deaths so far, cash entering live play, and recorded loadout in the economy view. Keep follow, both Nuke floors, utility, event log, economy and highlights available.
- [x] Add scoped hotkeys, fullscreen, a keyboard guide, and 44px playback controls at phone widths. Play and pause, short steps, round changes, and floor switching are available from the keyboard.
- [ ] Treat live HP, precise round clock, and changing inventories as data upgrades. Existing v3 bundles publish sampled positions, kills, utility, bomb events, and round snapshots. Only add those live fields after verifying parser output and introducing a backward-compatible format. For existing demos, cash and gear are snapshots and the time shown is elapsed gameplay time.

### Sources and checks

- Signed-in [Leetify Dust2 2D Replay](https://leetify.com/app/match-details/71412353-2751-4e71-bd3d-fb19649602a2/2d-replay) exposes direct round buttons, side-specific scoreboard cards, economy and health, a playback slider and speed, a bomb marker, fullscreen, and a hotkey guide. Use the information hierarchy and interaction conventions in Nupix’s design.
- [CS Demo Manager playback](https://cs-demo-manager.com/docs/guides/cs2-demo-playback-ui) separates a match-level round rail from the precise current-round timeline and supports following a player. [Its 2D viewer](https://cs-demo-manager.com/docs/guides/2d-viewer) provides a reference for keeping the lower floor accessible.
- Verify every player button, a no-duels selection, the three and four Nupix rows on the two fixtures, an exact duel seek, timelined kills and bomb events, economy, Nuke’s lower floor, keyboard and touch targets, and import or pending replay behavior.

## 2. Discovery and playback of highlights

- [x] Provide quick event filters, a round filter for match galleries, previous and next clip controls, and a context area. Link to the exact demo time when a published replay is available.
- [x] Store source sequences for future recordings and link to them using original round times. Use verified opening, after-plant, weapon, trade and timing metadata where available. Existing recordings may have less context.
- [ ] Run a live capture and verify original round sequence links and tag accuracy on a new published clip. Explicit low-buy and retake categorization and further overlap rules should use real demo fixtures before shipping. The existing one-tap, ace, clutch and failed-clutch rules are covered by tests.
- [x] Keep the native HUD, original killfeed, game audio, muted team voice, and existing clip URLs. The metadata-only change does not request a re-recording.

### Sources and checks

- [Allstar](https://allstar.gg/blog/allstar-autocapture) emphasizes short, automatically titled clips with eco, clutch and team context and includes the defuse outcome. Its [tag documentation](https://help.allstar.gg/hc/en-us/articles/12448689017751-Categories-Tags) is a reference for searching clips by evidence rather than reading a long list.
- [Medal’s Counter-Strike 2 triggers](https://support.medal.tv/support/solutions/articles/48001152414) list multikills, aces, headshots, deaths, and assists. Event groups are useful for discovery. Nupix’s demo evidence still determines eligibility and reverse highlights.
- [CS Demo Manager video export](https://cs-demo-manager.com/docs/guides/video) uses sequences from a demo with chosen POV and event boundaries. Verify real clips across a clutch, objective or support play, and reverse highlight before calling new recording rules proven.
- Verify both galleries, each clip-navigation control, filters with no matches, existing exact shared links, reverse playback, and access to the original demo moment.

## Checkpoints

| Item | Status |
| --- | --- |
| Research and plan | Written. Live Leetify replay was inspected using its available Dust2 rounds. Begin the three Match review items above. |
| Website implementation | Player buttons, roster-only Overview, Aim and Round impact comparisons, replay round rail, event timeline, live K/D, shortcuts, and fullscreen are implemented. Highlights supports quick type and round filters, clip navigation, context labels, and exact 2D links. The public smoke test is next. |
| Recorder implementation | New captures can carry weapons and original round segments. Opening and post-plant tags use demo evidence. The native HUD and shared asset paths continue to be used. Existing captures were not reprocessed. Runtime installation and a real capture are separate checks. |
| Production check | `c0b22f7` verified. Dust2 shows three Nupix players and Anubis shows four. Checked both player button groups, desktop fullscreen, the Nuke lower floor and L shortcut, next and previous rounds, economy, event seeking, round clip filters, previous and next clips, exact 2D clip links, and a legacy share URL. The Windows recorder’s three updated files were installed and hash-checked. |
| Phone-width follow-up | A round-13 link loaded the correct round, but the selected button could be outside the visible round rail. The rail now scrolls its selected round into view. A followed player is kept when their name uniquely matches the next round’s lineup. |
| Follow-up verification | `a47dd8f` verified on production. The round-13 button fits within the visible bar at 390px, the page fits the viewport, and the replay transport buttons are at least 44px tall. Following Brotato survives a round change. The Nuke timeline seeks to the recorded bomb plant, and both clip collections show quick type filters. Lint, production build, and all 54 tests passed. |

## Team review, preparation and sharing

1. Add round debriefs and conversion rates to Match Review. Derive the opener, confirmed player advantages, won clutches and starting loadout differences from published demos. Keep denominators visible and skip incomplete data. Each finding links to its round and timestamp.
2. Show replay and clip availability separately on the match list and review. Read completion from published files, including empty manifests, and open live progress through the local Windows recorder.
3. Add Map Prep under Matches. Use up to 12 recent games per map, count T and CT rounds only where their result is known, and link to examples and saved plays.
4. Add a Playbook page with plays saved from the replay, map and site filters, and round links. Add timestamped notes from the current replay position and a Collections page reachable from Highlights. Allow edits to saved plays and notes, and allow users to remove and reorder clips in a collection.
5. Save team-created items in browser storage. Share validated snapshots in Nupix URLs that teammates can open and save without an account. Avoid adding a hosted editing service to the public site.
6. Verify a published win, a published loss, a match waiting for its demo, and an empty clip manifest. Verify desktop and phone layouts, saved items after page reload, import from a shared link and its replay time, and playback from a shared collection.

The local build was checked against the 13–11 Dust2 win and the 10–13 Nuke loss. The Nuke debrief links to the recorded 5v3 in round 23. A note created at that point reopened at 29.297 seconds. Nuke Map Prep includes side-specific sample sizes and links to round examples. Preview checks also covered saving and filtering a play, reordering a two-clip collection, opening it from a shared link, and 390px layouts for the shared replay, playbook, collection and map prep. The latest remaining recorder check is still a real match supplied by an opted-in teammate.
