# Nupix · audit follow-up
Start at 806fe40. Resume with git status -sb and git log -4. Preserve recorder, shared links and existing saved items. Test with npm run check and muted browsers. Publish main and verify production. Track exceptions below.

## Release order
1. Navigation, compact layouts and keyboard usability
2. TV, favorites, player controls and Studio
3. Weekly magazine, team challenges, rivalry history, season awards and dashboard widgets
4. Evolving cards, achievement showcase, leaderboards and performance heatmaps
5. Review turning points, radar, playbook, comparisons and remaining audit screens
6. Regression checks, deployment and handoff

## Implementation checkpoint

The ten larger additions are TV, favorite playback, weekly issues, season awards, team challenges, rivalry history, customizable Home, evolving profiles, pinned achievements and side comparisons on maps. Weekly issues start Monday UTC. Favorites, layout preferences and pins belong to the current browser. Rival history uses names from recent demos and is provisional. Challenges use archived match stats. No new external services are required.

[x] indicates implemented or existing functionality. [~] indicates a partial implementation with follow-up below.

- Verify replay label collisions on dense rounds and phone landscape. The sticky dock contains transport and scrub controls. Event stepping stays in the page.
- Finish queue restoration across replay navigation and back. Display clip runtimes only when reliable timing data exists.
- Check Home touch previews, rear portrait alignment, rating picker search and map recommendation confidence. Comparison radar shares a scale for CT/T positions, kills and deaths. Utility and routes remain combined.
- Setup can detect missing or invalid links. The current public key does not expose expiry or redemption. Recorder success timestamps require a status source from the PC. Picks remain local.
- Next checks after release include a real teammate connection, PC recorder run and exported video inspection. Do not trigger those from browser smoke tests.

## Screen checklist
- [~] Home — Offer a compact returning-player layout with the last result above the lineup. Show match dates and scores on keyboard focus or tap as well as hover.
- [x] Matches — Add a fading edge and a round count. Scroll the selected round into view. Keep the featured scoreboard toggle inside the hero so it cannot be mistaken for the next result.
- [x] Review — Use a two-row mobile tab bar or add a visible More menu. Put the decisive round and a direct replay link alongside the comeback sentence.
- [x] Stats — Pin a compact player switcher while scrolling. Add personal-baseline deltas beside ADR, KAST and opening duels, with sample counts.
- [x] Duels — Use initials, side colors and an explicit teammate or opponent tag. Make the duel score open its exact round list with timestamps.
- [~] Replay — Separate overlapping labels and let tapping a portrait isolate one player. Put play, scrub and round step in a sticky bottom bar. Preserve the chosen floor and speed across rounds.
- [~] Highlights — Move transport directly under the video and collapse social tools into one drawer. Show the queued clip’s player, map and duration alongside Next.
- [~] MatchClips — Keep one consistent action order for both players. Add a return-to-round action that opens the associated timestamp and preserves the queue.
- [x] Roster — Offer a two-player selection mode with a pinned Compare button. Keep Premier, KAST and recent form in a compact first row with optional expanded stats.
- [~] Flip — Use the same ordered result component with a marked newest game on both sides. Match the rear portrait background and framing to the front. Label the flip action for keyboard users.
- [~] Ratings — Use a searchable two-player picker and label lines at their right endpoints. Provide an accessible date and rating table below the chart.
- [x] Player — Add sticky section links for Coach, Awards, Clips and Maps. Show one recent strength and one area to improve before the full attributes.
- [x] Compare — Center signed values on a visible zero line. Show shared game count and the date range next to the comparison mode.
- [x] Leaders — Pin category navigation and offer a compact top-three mode. Place the eligible match count beside every average and offer a minimum-games filter.
- [x] Playbook — Keep the selected actor and time visible above the map. Add drag-to-adjust points plus keyboard movement and redo.
- [~] Veto — Use one map selector with all available maps discoverable. Show why each map is recommended with a game count and confidence warning.
- [x] Hub — Use a compact section picker with the current player in the header. Let each player pin two frequently used hub tools to Home.
- [x] Chemistry — Show pair performance after two selections. Offer the last played lineup and a single-player swap preview.
- [x] Maps — Add a visible legend and sample count on the radar. Compare sides or two periods at the same intensity scale.
- [x] Studio — Offer a compact video-first editing view with a trim range and loop preview. Show estimated runtime and export format before starting an export.
- [x] Wrapped — Lead with a visible slide preview and progress dots. Let the player choose which stats to include before exporting.
- [~] Desk — Keep clear contrast on hover and distinguish selection with a checkmark. Explain why a replay is missing per match and show the last successful recorder check.
- [x] Room — Put an explicit local-only badge beside the submission button. Show the earliest qualifying match time in local time before locking picks.
- [x] Import — Use one page heading and list accepted file types and typical errors. Hide the PC folder action on unsupported devices and show transfer instructions.
- [~] Collections — Add a direct Browse clips action and a recent favorites shortcut. Support reordering and an estimated playlist length.
- [x] Notes — Let users start from the last replay they watched. Offer a timeline of notes with player and round filters.
- [~] Setup — Provide a copyable invite request and a link back to the replay desk. Show separate states for missing, expired and already-used invitations.
- [x] Search — Group results by player, match, clip and tool with a count for each. Add keyboard hints and preserve the last query when returning from a result.
- [x] Favorites — Undo removal Play all and filter
