# Nupix design pass
1. Prioritize radar, video and heatmaps. Fold secondary controls, preserve shared links and playback.
2. Compact rankings, filters and match summaries. Surface personal context and review actions.
3. Connect home, roster, form, playbook and global search. Keep the lineup static.
4. Check accessibility, reduced motion, phone and desktop interactions. Run check, publish and repeat smoke tests on production.

## Release checkpoint

Implemented steps 1–3. The search dialog loads match history on demand. Profile and leaderboard personalization uses the existing device preference. Replay labels yield to the followed player in crowds. Live HP and loadouts depend on demo coverage. Clip glow falls back to cyan when video pixels are unavailable.

Local verification passed formatting, TypeScript, lint, 153 tests and the production build. Chrome exercised home, match filters and scoreboard, Anubis round 4, player follow, video and cinema, favorites, per-match rankings, heatmaps, roster flips, profile navigation, playbook links and search. Widths tested were 320, 375, 820 and 1366 pixels. After deployment repeat on the public URL at phone and desktop sizes.
