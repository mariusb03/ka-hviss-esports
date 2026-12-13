# Nupix match review, 2D replay, and highlights

## Resume point

- Baseline is `cb03d9d` on `main`. Production is [Nupix](https://nupix.vercel.app/). Earlier site-wide work is recorded in [the audit plan](NUPIX-IMPROVEMENT-PLAN.md).
- Implement and verify Match Review first, then 2D replay, then Highlights. A slice is ready to resume from the first unchecked item below. Record what shipped and any outstanding test after every push.
- Use Dust2 13–1 (`71412353-2751-4e71-bd3d-fb19649602a2`) for a complete replay and clips, Anubis 13–11 (`6c9e5f8d-c9c8-4da8-94ec-ddff8cc2173c`) for the four-member roster and missing-demo state, a synced Nuke match for upper and lower floors, and `#highlights/bcfd001b-c45a-418c-b3d1-e1660a8b76dd/14-22359` for a previously published share link.

## 1. Match review and 2D replay

### Match review

- [ ] In Player stats and Head to head, replace the player dropdown with directly clickable name buttons. Order Nupix first, keep every recorded player available, show which player is selected, and make the whole row usable on a phone and with the keyboard. Keep existing links that preselect a player. Player stats shows every player with match data; Head to head can also show players present in the demo who had no recorded duels.
- [ ] Keep only verified Nupix roster members in the Overview scoreboard, standout cards, and the comparisons beneath it. Use Steam IDs for membership. Leave the score, round history, detailed individual reports and both teams in the replay. The included stats are chosen for comparison across players in this match.
- [ ] Add two compact comparison tables beneath the main scoreboard. Start with spotted accuracy, time to damage and counter-strafing under Aim. Use rounds survived, flash assists, openings won/lost and clutch wins under Round impact. Keep zeroes where measured and show a dash for missing values. For demo-only columns explain coverage and leave proprietary Aim and Utility ratings out.

### Replay

- [ ] Build a visible W/L round rail within the replay. Keep previous and next round and the existing 5- and 15-second steps. Group play, speed and seek together, mark kills and bomb events on the round timeline, and make markers actionable without depending on color. Keep direct round and timestamp links working.
- [ ] Put the map and live player cards together. Show the side, alive status, kills and deaths so far, cash entering live play, and the recorded loadout in the economy view. Keep follow, both Nuke floors, map layers, utility, event log, economy and highlights available. Surface the selected round and its winner in the same workspace. Missing demo fields get an unavailable state.
- [ ] Add scoped keyboard controls and fullscreen to the replay. Use Space for play or pause, Left and Right for short steps, J and K for rounds, L for the Nuke floor, and F for fullscreen. Ignore form fields and unrelated page shortcuts. Show a concise key guide. Improve phone layout by keeping the current round and transport above the map and the stat rail immediately below it.
- [ ] Treat live HP, precise round clock, and changing inventories as data upgrades. Existing v3 bundles publish sampled positions, kills, utility, bomb events, and round snapshots. Only add those live fields after verifying parser output and introducing a backward-compatible format. For existing demos, cash and gear are snapshots and the time shown is elapsed gameplay time.

### Sources and checks

- Signed-in [Leetify Dust2 2D Replay](https://leetify.com/app/match-details/71412353-2751-4e71-bd3d-fb19649602a2/2d-replay) exposes direct round buttons, side-specific scoreboard cards, economy and health, a playback slider and speed, a bomb marker, fullscreen, and a hotkey guide. Use the information hierarchy and interaction conventions in Nupix’s design.
- [CS Demo Manager playback](https://cs-demo-manager.com/docs/guides/cs2-demo-playback-ui) separates a match-level round rail from the precise current-round timeline and supports following a player. [Its 2D viewer](https://cs-demo-manager.com/docs/guides/2d-viewer) provides a reference for keeping the lower floor accessible.
- Verify every player button, a no-duels selection, the three and four Nupix rows on the two fixtures, an exact duel seek, timelined kills and bomb events, economy, Nuke’s lower floor, keyboard and touch targets, and import or pending replay behavior.

## 2. Discovery and playback of highlights

- [ ] Add an event filter for browsing on the shared match gallery and overall Highlights page, with quick access to positive and reverse clips and labels with verified context. Keep player, match, map, type and sort in the existing viewer. Add previous and next clip controls to the player, useful share/download actions, and a small context area that carries match/round and verified scenario details. Link to the exact time of a play in 2D when the demo’s timing is available.
- [ ] Provide edited clip chapters from stored source sequences for future recordings. Preserve sequence order and original match elapsed times. Prefer quality tags such as clutch size, opener, low buy, retake, or bomb-related play only with objective data. Link to the original match time separately from MP4 time because fast cuts remove quiet sections. Existing clips can show tags already recorded in their manifest.
- [ ] Make auto-selection and presentation two independently testable steps. Use event groups as in Medal, the evidence-based timing and payoff of CS Demo Manager, and Allstar’s descriptive titles and smart trims. Keep strict one-shot one-kill validation, complete ace or clutch outcomes, cut quiet stretches only, and preserve all distinct qualifying clips. Start editorial refinement with explicit setup/payoff checks and suppress overlapping fragments of a stronger clip. A first live capture needs an idle Steam session and a valid demo.
- [ ] Keep the native CS2 HUD, original killfeed, game audio, and muted team voice for future captures. Existing MP4s and shared URL keys remain available. Existing clips remain available when new recorder metadata is introduced.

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
