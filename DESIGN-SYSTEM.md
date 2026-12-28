# Nupix design system

## 1. What the live walkthrough exposed

The baseline was production commit 9838a84. The walkthrough used a 1440 × 950 desktop viewport and a 390 × 844 mobile Chromium viewport. Both sessions started empty. Server writes were blocked. Favorites were local to the temporary session.

1. **Home → latest match.** The large lilac poster, lime stripe, floating star and angled name tags fought the score. Portrait order came from roster order and the names gave no clue why those players mattered. Rank the featured roster members by recorded kills, show kills and deaths and link each to their performance in this match. Give the score its own solid field.
2. **Matches → search → review.** Clearing filters required reopening a disclosure. On phones, names were truncated and a wide table duplicated a second list. Keep the reset action beside the count even at zero results. Start with the full name, K/D/A and ADR. Offer the sortable board as a toggle.
3. **Review → replay → clip.** Several 22 px timeline targets overlapped when multiple kills happened in quick succession. Keep their true positions as ticks and place separate timestamp buttons underneath. Hide both when spoilers are off.
4. **Highlights → save → Favorites.** The mobile video queue came before the library links. Move the library and mode selectors above playback. Keep the share, favorite and replay controls in the first viewport at 390 × 844.
5. **Roster → profile → compare.** The attribution text missed the normal-text AA threshold. Loading and missing comparison values looked identical. Use the muted text token and name the pending player.
6. **Rankings → filter → map.** Repeated blocks and nested controls obscured what a number represented. Keep the aggregation switch beside a concise period and sample summary. Show ranked players, values, games and distance to the leader together.
7. **Team → weekly → replay desk.** A week with no games opened to a dead end. Hundreds of archived games had no search. Start with the most recent populated week and label it explicitly. Combine player, map and date terms with replay availability and keep review and replay destinations separate.

## 2. Palette and typography

The active brand source is public/nupix-icon.webp. The secondary source is public/logo.png, the Ka Hviss crest. Sampled colors are averages within high-frequency RGB buckets. The accent, text and semantic extensions are chosen for contrast. The Nupix name and logo stay unchanged.

| Token | Hex | Usage |
| --- | --- | --- |
| color-bg | #000C15 | Page canvas, sampled |
| night | #01141B | Hero and navigation, dark text on light badges, sampled |
| surface-deep | #041B24 | Recessed areas, sampled |
| panel | #09232E | Default data module |
| panel-raised | #123440 | Raised controls and selected layers |
| rule | #254A59 | Decorative dividers only, sampled |
| steel | #396576 | Decorative steel, sampled |
| line | #648795 | Interactive boundary on dark surfaces |
| ink | #FDFDFD | Body text, sampled |
| paper | #E9F5FD | Display text and photo edge, sampled crest |
| muted | #B6CDD6 | Metadata and support copy |
| accent | #69E7D8 | Actions and selection |
| accent-hover | #A1F6EB | Hover emphasis |
| ice | #9DD5FF | Information and second place |
| amber / color-warning | #FFCB80 | Draw, caution and pending |
| positive | #70E6AD | Win, positive change |
| negative | #FF9C94 | Loss, negative change |
| focus | #FFDA8D | Outer focus outline paired with dark inner edge |

Use labels or signs alongside color. Use dark ink on solid accent backgrounds. Keep meaningful text on opaque surfaces or protected by an opaque caption. Decorative dividers cannot identify controls on their own. Across the default dark surfaces, the weakest specified text pair is negative on raised at 6.56:1. The interactive border on raised measures 3.42:1. Normal text needs 4.5:1, large text and meaningful control boundaries need 3:1. Test rendered combinations, including hover and focus, after changing a token.

Use Barlow Condensed italic 900 for score and section headings. Use Barlow and system sans-serif for content. Desktop display sizes are 44–86 px, section titles 26–36 px and body copy 16 px. On phones, scale display type to fit and reserve 12–14 px for captions. Keep numeric columns tabular. Body line height should be 1.4–1.5 and tightly set display type 1–1.1.

Use a 4 px base with 8, 12, 16, 20, 24 and 32 px steps. Separate related controls by 8 px and modules by 12–16 px. Give a primary panel 20 px internal padding on desktop and 14 px on phones. Use 6, 10 and 14 px radii. Prefer one-weight Phosphor outline icons. Filled hearts and crowns represent state. Keep text labels for ambiguous actions.

## 3. Layout blueprint

| View | First decision | Supporting material and disclosure |
| --- | --- | --- |
| Home | Latest match and two player links occupy the wider left column. Team form occupies the right. | A full-width match story precedes recent matches and the latest clip. Stack on mobile with one featured player. Show how many recent results have known scores. |
| Match list and review | Search, score, player summary and review entry | Collapse advanced filters, round history and comparison. Keep direct links to map prep and demo import. |
| Replay | Radar, play and skip, round status | Keep timestamps separate from the map. Place POV portrait beside the source video and preserve hidden-result mode. |
| Highlights, reverse, favorites and collections | Select a collection, play a clip and save it | Fit media without stretching. Keep the player cutout with the clip identity. Move recording help below the queue. |
| Roster and profile | Portrait, Premier rating and change, recent form | Two cards per phone row where space permits. Keep detailed stats, historical chart and comparison reachable. |
| Rankings and map prep | Group, sample, units and podium or map record | Secondary ranks, custom ranges, definitions and map drafting expand on request. |
| My season | Match story for the selected player, followed by the player pass, latest match and best ADR | Form deltas, rating history, then XP rules, challenges and awards. |
| Weekly, awards, Wrapped and chemistry | Recognizable players paired with a dated result or shared sample | Separate playback and exports. Preserve score eligibility and show low sample sizes. |
| Heatmaps, TV and Studio | Canvas or video first | Group controls by the selected map, floor, player and period. Retain the sample and legend. |
| Replay desk, import and setup | Find an archived match, choose a file or get an invite | Coverage diagnostics and recorder-only actions stay secondary. Keep the practice room separate from public navigation. |

Use the existing transparent portrait masks with top-center alignment, preserved aspect ratio and consistent framing within each component. Never stretch faces or use a generic roster face to stand in for an unknown opponent. When comparing images at different breakpoints check the crown of the head, eye line, label clearance and touch area.

## 4. Verification boundaries

Automated contrast checks cover only rendered states the browser can resolve. Text over imagery, native media controls, motion, seasonal themes, zoom, assistive technologies and real touch devices need further manual verification. A passing scan is not WCAG certification. Fixture captures are examples, not live performance claims.


## 5. Match stories and motion

Home uses the recent team feed. My Season uses merged history. Both use the player's most recent appearance, with the same mode and an optional same-map filter. A gold ticket header (#FFCB82 with #131C21 ink) identifies the story. A star marks a new high over at least two previous comparable games. ADR is preferred, with kills as the fallback when latest ADR is missing. Keep zero values, omit missing values and compare against up to five earlier observations. Selecting a player on Home updates the same device preference used by Team Hub and rankings.

The kill race compares total kills in up to ten games both players appeared in. Positive margins favor the selected player. Each margin links to the original scoreboard. These comparisons do not measure kills against each other. The initial rival has the largest shared sample, breaking ties by the closest record. Next-round suggestions require recorded statistics and describe a practice idea, without inferring the cause of a result.

Use brief, one-shot motion for score stamps, winning sparks, portraits, form, favorites, charts and a new high. Keep interaction available throughout. Respect both the operating system and the site's reduced-motion preference. Leave replay playback timing independent.

## 6. Arcade and post-match playback

Home and match overview open a voluntary fullscreen recap. Frames use the existing map and masked player photos. The 4.2-second holds, slanted curtain, portrait entrances and victory confetti respond to system and site motion preferences. Reduced motion starts with manual stepping. Arrow keys change scenes and Escape closes playback. No soundtrack or background video downloads are required.

Team Hub → Arcade uses the merged archive and a player's stable roster ID. Six single-match badges unlock on reaching 25 kills, 100 ADR, 12 headshots, five round MVPs, four trade kills or three flash assists. Four career badges share the existing honors criteria. Equipment is a per-player device preference. Records show the first game to reach a best and the measured sample. The recap compares a match with earlier observations only and suppresses record claims when history is incomplete.

Three squad goals rotate every Monday at 00:00 UTC. Each counts matches with at least two roster members on the same identified side. Split lineups are excluded. The previous week's goals and contributions remain accessible. Player XP and the existing individual weekly goals are separate.
