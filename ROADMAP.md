# Nupix roadmap

Keep open work here. Use Git history for past release checklists. Follow [AGENTS.md](AGENTS.md) for release checks.
Product and interface follow-ups are tracked in [AUDIT-ROADMAP.md](AUDIT-ROADMAP.md).

## Development sequence

- Task 12A is complete. Application composition and frontend feature boundaries are established.
- Task 12B is complete. Highlight browsing and replay playback have separate modules and state owners.
- Task 12C is complete. Public HTTP reads, Room commands and practice storage, match data coordination, and player queries have focused boundaries.
- Task 12D is complete. Replay and player styles load with their routes, and Home clip previews use build-time summaries.
- Task 12.5 is complete. Playwright covers the main browser journeys and runs in its own Frontend E2E job.
- Task 12.6 restores historical favorites and checks Live Odds seeking and history restoration against the integrated frontend.
- Task 14A adds local recorder publishing safeguards. Tasks 14B.1 and 14B.2 implement the inactive PR publishing path and its recovery. Task 14C remains.

## Task 14 — Recorder publishing

### Current operation and recovery

- The signed-in Windows task runs the copied Node 24+ runtime. The application and CI use Node 22.24.0. The installer includes the Steam, parsing, highlight selection and Live Odds imports. Steam and the helper supply match metadata. The worker verifies players, scores and time before downloading a demo. Capture also requires CS2 to be closed, with CS Demo Manager and FFmpeg/ffprobe configured.
- The publisher checkout refreshes monthly match stats from the leaderboard feed. The merge preserves known player values on partial snapshots, tracks match aliases, and replaces each changed JSON file by rename. The worker then stages round summaries and match stats, separate versioned motion, and video manifests with their rendered MP4s and posters. It commits the generated index, synchronizes with main, and pushes directly. Vercel deploys through the existing integration and the recorder checks for the public clip.
- The updater stages exact outputs under `src/data/stat-history/`, `src/replay/published/`, `public/replay-data/`, `src/replay/video/` and `public/highlight-videos/`. It checks every outgoing commit, limits writes to regular generated files and stops on a mixed index. A failed push retains the local commit. A clean divergent checkout can rebase and retry. For a conflict or local edits blocking a rebase, inspect the dedicated checkout before continuing. A crash can leave complete but unstaged files or temporary sidecars. Rename protects each JSON file independently, so inspect incomplete cross-month batches before staging them.

### Retention

Current round summaries use motion v3. The checkout still contains motion v1 and v2 directories. The player uses the summary's version in its request URL. Eight manifests use video v2, which addresses media by round number. The 23 v3 manifests use round, timestamp and optional sequence, with six `previousClips` entries retaining legacy paths. Two unversioned MP4s also remain. Saved clips, collections and shared URLs rely on historical identities, including archived clips excluded from discovery. Before cleanup, verify manifest references, match aliases, saved and shared links, direct asset URLs and old deployed bundles. Retention decisions need owner approval.

### PR publishing and cutover

- **14B.1 and 14B.2.** The isolated checkout pushes generated-only commits, associates the required CI jobs with the PR's exact test merge, and leaves approval and merge to an authorized operator. Ordinary and squash merges require an exact generated payload match at the verified merge commit. The recorder retains local history and pending deployments. A retained squash branch or ambiguous payload requires operator recovery. Direct publication remains the default until activation is approved.

#### Task 14C activation checklist

1. Verify Node 24+, the installed runtime, and the signed-in task account's Steam, Git and GitHub CLI access.
2. Check both publisher checkouts for pending commits, staged files, and unresolved operations.
3. With the owner, run a representative batch through the dedicated branch and draft PR.
4. Verify required hosted checks and independent review for the exact head and base.
5. Confirm the manual merge, then establish an approved read-only lookup for the commit currently served by the Vercel production alias.
6. Verify the resulting replay summaries, motion and video assets with pending and later-deployment cases.
7. Obtain separate owner approval for the proposed branch rules.
8. Apply and verify the intended branch protection, including behavior when the base advances.
9. Remove the direct-push exception after the protected PR route and deployment have been verified.
10. Document rollback. Pause capture and publication, preserve both checkouts and the local publication history, reconcile outstanding data, and resume only through an approved route.

## Validation and data gaps

- Verify physical touch gestures and valid demo import when a small, shareable fixture is available. Review the digest’s archive loading and layout shifts with production measurements.
- Browser tests cover filtered match-list position and selected highlight and queue position on return from review. Recheck those paths after navigation changes.
- The recorder installer import check covers highlight selection and its Live Odds dependencies. Validate the installed Node 24+ runtime and a representative capture during an authorized recorder check.
- Setup can detect missing or invalid links. The current public key does not expose expiry or redemption. Recorder success timestamps require a status source from the PC. While Team Room sync is disabled, picks stay on the device.
- Next checks after release include a real teammate connection, PC recorder run and exported video inspection. Do not trigger those from browser smoke tests.

## Demo verification

- [ ] Treat live HP, precise round clock, and changing inventories as data upgrades. Existing v3 bundles publish sampled positions, kills, utility, bomb events, and round snapshots. Only add those live fields after verifying parser output and introducing a backward-compatible format. For existing demos, cash and gear are snapshots and the time shown is elapsed gameplay time.
- [ ] Run a live capture and verify original round sequence links and tag accuracy on a new published clip. Explicit low-buy and retake categorization and further overlap rules should use real demo fixtures before shipping. The existing one-tap, ace, clutch and failed-clutch rules are covered by tests.

## Data coverage

Older matches without map results can still contribute individual stats. Missing ratings must remain distinct from zero. Match odds exclude missing results and ties.

- Exact proprietary per-match Aim and Utility ratings were not exposed in the sampled public feed. Nupix uses observed accuracy, reaction time, utility, and round metrics.
- A separate FACEIT integration would need a developer key and a decision about mixing FACEIT matches with the current Nupix history. The sampled team feed was entirely Valve Premier.

## Integration handoff


No remote storage was authorized yet. Leave room disabled until approval. Use a dedicated Supabase project only after checking cost. Run server/team.sql once as database owner. Add SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (legacy server JWT) and a random NUPIX_SESSION_SECRET of at least 32 bytes in Vercel production server settings only. Redeploy. Sign in at https://nupix.vercel.app/#hub?tab=room through Steam OpenID. Verify with two roster accounts and a non-member. Test sign-out, posts, stars, private favorite backups and merge, shared plans, locked picks and Brotato moderation. Room reads the most recent 1000 visible entries. Add pagination before that limit. Never paste secrets into chat, git or client variables.

Optional Discord worker uses modern Node with TypeScript stripping. Run node scripts/team-discord.mjs --check offline. For live use install discord.js v14 in the separate worker checkout, configure DISCORD_TOKEN and DISCORD_GUILD privately and run node scripts/team-discord.mjs. This registers six guild commands using local published files. Only enable DISCORD_CHANNEL and --announce with explicit permission to publish new match and clip alerts. Keep that checkout updated. No interaction with Steam credentials.

## Remaining after this release

Verify live integrations once approved. Add authoritative server settlement, automatic private favorite reconciliation, recording progress relay, record alerts, remaining edition variants and exact movement and shot telemetry if the parser provides reliable evidence. Current Discord poll uses a static map list. New tools do not replace the PC recorder or modify its tasks.
