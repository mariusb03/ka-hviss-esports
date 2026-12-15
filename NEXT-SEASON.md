# Nupix · next season
Baseline 0b12f16. Resume by reading this file, git status -sb and git log -4. Preserve the existing public archive, Steam secrets on recorder PC, scheduled sync, lineup and public links. Ship additive changes. Never commit secrets, raw demos or private team content.

1. Inspect Supabase and deployment. Implement authenticated roster-only storage, Steam sign-in, permissions, privacy, shared favorites, votes, discussion, plans, notifications and recorder status. Keep local functionality without credentials.
2. Derive and test demo insights. Separate measured events from estimates. Check positions, movement, trades, isolation, spend, plant and pressure samples against actual demo.
3. Create transparent player attribute cards, earned editions, evolving medals and secret achievements. Require samples.
4. Use evidence for coach, timed replay links, before/after windows, fatigue proxies and five-player chemistry, roles and veto.
5. Prepare Discord commands and opt-in event delivery. No unsolicited posts. Check external configuration.
6. Build map whiteboard with editable timed paths, utility, players, playback, replay import and sharing.
7. Build clip editor, compilations and seasonal recap exports. Preserve existing MP4s, avoid game launches.
8. Build prediction competitions with locked picks, result-based scoring and season standings.
9. Polish navigation, notifications, themes, mobile install and personalization. Test reduced motion and responsive layouts.
10. Run npm run check, real demo checks and muted Chrome tests, commit and push main, verify GitHub and production. Log completed scope, pending integrations and next steps here.

## Checkpoint · December 15

- Implemented profile cards, tier dates, secret achievements including 1v5, coach, session samples, five-player suggestions and veto link. Round lab reports approximate spacing, kills under pressure, spend and plants. No mental-state or line-of-sight inference.
- Playbook supports saved timed paths and utility, map floors, URL sharing and recognized roster positions from replay. Studio supports captions, trim, half speed, slow repeat, personal montage, vertical and landscape. Wrapped exports recap slides.
- Team room provides local practice, one ticket per player per UTC day, calendar-year scores. Uses first finish at least one hour later because verified starts are unavailable. Review first kill on demand. Device picks are editable through browser storage and do not enter the shared league.
- Home digest toggle, Light surround theme, install manifest and offline notice. Only the notice works offline.
- Verified npm run check with 162 tests. Muted Chrome checked 1366, 820, 375 and 320 widths. One-second trim measured 0.987 s. Real local demo imported with ten player directions and automatic round advance. Discord command output smoke checked locally.
- Release verification after push: check GitHub statuses and open /#hub?tab=room, /#playbook, /#hub?tab=chemistry, /#player/76561198285667407 and /#hub?tab=studio on phone and desktop.

## Integration handoff

No remote storage was authorized yet. Leave room disabled until approval. Use a dedicated Supabase project only after checking cost. Run server/team.sql once as database owner. Add SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (legacy server JWT) and a random NUPIX_SESSION_SECRET of at least 32 bytes in Vercel production server settings only. Redeploy. Sign in at https://nupix.vercel.app/#hub?tab=room through Steam OpenID. Verify with two roster accounts and a non-member. Test sign-out, posts, stars, private favorite backups and merge, shared plans, locked picks and Brotato moderation. Room reads the most recent 1000 visible entries. Add pagination before that limit. Never paste secrets into chat, git or client variables.

Optional Discord worker uses modern Node with TypeScript stripping. Run node scripts/team-discord.mjs --check offline. For live use install discord.js v14 in the separate worker checkout, configure DISCORD_TOKEN and DISCORD_GUILD privately and run node scripts/team-discord.mjs. This registers six guild commands using local published files. Only enable DISCORD_CHANNEL and --announce with explicit permission to publish new match and clip alerts. Keep that checkout updated. No interaction with Steam credentials.

## Remaining after this release

Verify live integrations once approved. Add authoritative server settlement, automatic private favorite reconciliation, recording progress relay, record alerts, remaining edition variants and exact movement and shot telemetry if the parser provides reliable evidence. Current Discord poll uses a static map list. New tools do not replace the PC recorder or modify its tasks.
