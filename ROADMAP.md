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
- Task 14 remains. Review recorder publishing, archive serialization, and branch protection. Investigate legacy replay-data retention and historical link compatibility before proposing any cleanup. No deletion is approved.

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
