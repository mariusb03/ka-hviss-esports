# Nupix visual polish · starting revision 848a768

Resume by reading AGENTS.md, git status -sb, git log -5 and the first open checkpoint here. ROADMAP.md tracks the earlier feature release. Keep automated match uploads, user work and local recorder state intact. Preserve deep links, original highlight volume, data evidence and the unobstructed homepage lineup.

1. [x] Foundation and Home. Add Hub navigation with phone layout. Keep the cyan and orange palette. Unify controls, typography, empty/loading states and reduced-motion-safe page entrances. Feature the newest match with a form chart. Test direct navigation and portrait links.
2. [x] Review. MVP reveal, accessible score differential graph and up to three linked turning points using documented round evidence. Improve scoreboard spacing and tint without changing sorting or star alignment. Check ties and missing replays.
3. [x] Highlights. Cinematic frame gallery with categories and players, dedicated favorites view backed by the existing device keys, smooth clip changes. Check saved/empty states, direct shares, mute and queue.
4. [x] Hub. Distinct sections, shorter copy, interactive chemistry graphics, immersive full-screen Wrapped with exits, keyboard controls, reduced motion and card export.
5. [x] Profiles. Individual accent and portrait, interactive form history, standout personal records, illustrated achievements and optional unlock audio following sound preferences. Verify missing samples and muted default.
6. [~] Release. Format, lint, typecheck, unit tests and production build. Exercise desktop and phone including keyboard and overflow. Commit only scoped changes, integrate automated data commits safely, push main and verify live at https://nupix.vercel.app. Record residual limitations.

## Evidence and resume notes
No new third-party services or credentials needed. If interrupted, inspect uncommitted files against these criteria before restarting.

Local gate passed. 153 tests, formatting, typecheck, lint and production build. Headless Chrome widths 320, 375, 820 and 1366 passed including keyboard replay navigation, score evidence, saved gallery after reload, clip volume, profile graph selection and Wrapped arrow/Escape. Sound preference toggled in muted Chrome, no audible assessment. All eight home portraits remain unobstructed. Scores use real evidence rather than win probability estimates. The favorite gallery remains browser-local. Wrapped uses a full-viewport modal that supports Escape and Close.

Release handoff. Check git log and origin/main for the polish commit, then verify #favorites, #hub?tab=wrapped and #review-6c9e5f8d-c9c8-4da8-94ec-ddff8cc2173c on the deployed domain. In the original workspace the browser harness is ../tmp/polish2.cjs live. No need to republish if those checks already passed.
