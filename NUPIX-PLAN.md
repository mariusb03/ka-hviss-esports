# Nupix visual release

Base 178a250 on main. Resume by reading this file, AGENTS.md and git status, then run npm run check. Keep the existing routes, domain helpers, archive, pipelines and recorder intact. Commit and push each verified batch. Review the deployed site after publishing.

## Delivery sequence
- [x] A. Shared interaction layer. Opt-in sound, motion-safe route transitions, navigation, logo, loading skeletons, metric explanations, animated values, seasonal palettes, ambient effects and team surprise. Keep keyboard focus, reduced motion and direct URLs working.
- [x] B. Team identity. Use existing eight portraits, map photos and the recent feed for the home banner, activity, streak and weekly honors. Offer collectible cards alongside the detailed roster. Profiles get radar, role, map and teammate context, career records and achievements. Show rarity and evidence, persist seen unlocks locally.
- [x] C. Competition. Add result reveals, round momentum, individual awards, rating feedback, comparison score, rivalry history and winner reveal. Build podiums, gaps, movement and all-time records from the same ranked inputs. Respect ties and missing values.
- [x] D. Viewing. Featured weekly highlight, player thumbnails, mute-on-hover previews, reverse theme, cinema, reactions and cancellable countdown. Extend existing replay controls with player health, clutch, round transitions and event context. Preserve timing and fullscreen behavior.
- [ ] E. QA and deployment. Test domain edge cases, formatting, types, lint, build and browser interactions at mobile and desktop widths. Verify production assets, GitHub checks and a clean branch. Record any outstanding gaps here.

## Evidence rules
Use actual roster IDs and dates. Distinguish recent sample, archive and demo coverage. Only award events supported by the available data. A lost round alone cannot establish a 1 HP duel, a flawless ace or a site defense. Document unavailable fields and never invent unlocks. Keep automatic audio off, avoid reloading clips or fetching all demos on the homepage. Use local browser preferences only for personalization. Do not modify generated team records or publish private data.

A/B checkpoint. 143 tests and local desktop/mobile flows passed. Themes and sounds live in the footer. Trophy history uses Leetify, archived Nupix matches and published clips. Continue with C.

## Follow-up release • 14 December 2026
1. [ ] Replace the navigation morph with a stable underline. Check deep links, keyboard and reduced motion.
2. [ ] Home hover/focus player previews and a compact roster shortcut without duplicated photos.
3. [ ] Center collectible rows, add stats, accessible flipping and rear poses from output/Nupix-360. Keep a separate profile action.
4. [ ] Use masked half-body portraits in roster and player reports.
5. [ ] Give achievements criteria, meaningful progress, context and a distinction between missing data and locked goals.
6. [ ] Add useful stats and replay availability to collapsed match rows.
7. [ ] Device-local favorites with a filter, fix highlight whitespace and verify queue height on desktop/mobile. Keep volume and mute.
8. [ ] Diagnose the actual Windows teammate sync, history cursor, downloads and publishing. Keep credentials private and distinguish unconnected accounts, unavailable demos and parser failures.
9. [ ] Totals versus per-match rankings. Use recorded matches per stat, retain rates, handle ties and period filters.
10. [ ] KAST for match and player. Count a round once for kill, assist, survival or traded death. Use verified round samples, expose denominator and exclude incomplete demos.
11. [ ] Inspect and import eight Downloads/* MVP.mp4 files, select by round MVP count among Nupix players, handle ties/unknown counts and avoid autoplay downloads.

Verify with npm run check, browser flows, GitHub checks and live deployment. Never commit local sync state or raw demos.

C/D checkpoint. 145 tests passed. Desktop and phone flows passed including stored mute and volume after reload. A nine-round Mirage demo yielded 272 health samples. Continue with follow-up checklist, then E.
