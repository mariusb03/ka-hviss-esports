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
- Task 14A adds local recorder publishing safeguards. Tasks 14B.1 and 14B.2 implement the inactive PR publishing path and its recovery. Task 14C.1 adds the guarded alias lookup and preflight. Production activation remains Task 14C.2.

## Task 14 — Recorder publishing

### Current operation and recovery

- The signed-in Windows task runs the copied Node 24+ runtime. The application and CI use Node 22.24.0. The installer includes the Steam, parsing, highlight selection and Live Odds imports. Steam and the helper supply match metadata. The worker verifies players, scores and time before downloading a demo. Capture also requires CS2 to be closed, with CS Demo Manager and FFmpeg/ffprobe configured.
- The publisher checkout refreshes monthly match stats from the leaderboard feed. The merge preserves known player values on partial snapshots, tracks match aliases, and replaces each changed JSON file by rename. The worker then stages round summaries and match stats, separate versioned motion, and video manifests with their rendered MP4s and posters. It commits the generated index, synchronizes with main, and pushes directly. Vercel deploys through the existing integration and the recorder checks for the public clip.
- The updater stages exact outputs under `src/data/stat-history/`, `src/replay/published/`, `public/replay-data/`, `src/replay/video/` and `public/highlight-videos/`. It checks every outgoing commit, limits writes to regular generated files and stops on a mixed index. A failed push retains the local commit. A clean divergent checkout can rebase and retry. For a conflict or local edits blocking a rebase, inspect the dedicated checkout before continuing. A crash can leave complete but unstaged files or temporary sidecars. Rename protects each JSON file independently, so inspect incomplete cross-month batches before staging them.

### Retention

Current round summaries use motion v3. The checkout still contains motion v1 and v2 directories. The player uses the summary's version in its request URL. Eight manifests use video v2, which addresses media by round number. The 23 v3 manifests use round, timestamp and optional sequence, with six `previousClips` entries retaining legacy paths. Two unversioned MP4s also remain. Saved clips, collections and shared URLs rely on historical identities, including archived clips excluded from discovery. Before cleanup, verify manifest references, match aliases, saved and shared links, direct asset URLs and old deployed bundles. Retention decisions need owner approval.

### PR publishing and cutover

- **14B.1 and 14B.2.** The isolated checkout pushes generated-only commits, associates the required CI jobs with the PR's exact test merge, and leaves approval and merge to an authorized operator. Ordinary and squash merges require an exact generated payload match at the verified merge commit. The recorder retains local history and pending deployments. A retained squash branch or ambiguous payload requires operator recovery. Direct publication remains the default until activation is approved.

### Task 14C.2 activation and rollback

**A. Prepare with the recorder owner.**

1. Fetch `origin/main`, record its SHA, and verify the exact hosted run and its `check`, `Dependency audit`, and `Frontend E2E` jobs. Review the quality reports. Agree on a maintenance window and a stable base for the pilot.
2. On the recorder PC, record the task account, executable, runtime version, non-secret settings, and whether the task is enabled. Observe the task with `Get-ScheduledTask -TaskName 'Ka Hviss Steam Replay Sync'`. After it finishes, disable new starts with `Disable-ScheduledTask -TaskName 'Ka Hviss Steam Replay Sync'`. Recheck for a running or queued instance and let it finish before touching the checkout. Keep the existing schedule.
3. Inspect both checkouts with `git -C <checkout> status --short --branch`, the preflight, and `git ls-remote origin refs/heads/main refs/heads/recorder/publish` from the verified publisher checkout. Preserve restricted backups of both full checkouts, including Git refs, staged files and local media, and the publication history. Keep the existing capture setup and task account credentials in place. Reconcile unfinished work through the approved route before cutover.
4. From the verified application checkout, use `powershell -ExecutionPolicy RemoteSigned -File scripts/install-steam-sync.ps1 -Update` while the recorder is idle. Run the [documented preflight](README.md#recorder-publishing-modes) on the updated runtime. Confirm Node 24+, Git, Python, Steam and helper configuration, CS Demo Manager, FFmpeg and ffprobe, and GitHub and Vercel access under the actual scheduled-task account. Confirm the Vercel project and single-deployment routing with its owner. The only new calls are authenticated GETs for the alias and the assigned deployment with Git metadata.

**B. Pilot one approved batch.**

5. Set `KA_HVISS_PUBLISH_MODE=pull-request` for the scheduled-task account only. For a Windows user environment setting, run `[Environment]::SetEnvironmentVariable('KA_HVISS_PUBLISH_MODE', 'pull-request', 'User')` as that account and start a fresh sign-in session. Verify inheritance in the task environment without displaying secret variables. Use `Enable-ScheduledTask -TaskName 'Ka Hviss Steam Replay Sync'` and arrange one owner-approved batch using the existing recorder control.
6. Check the generated-only branch, the draft PR, and the expected head and base. Independently inspect the quality artifacts and record the exact review receipt as documented in the README. Mark ready and recheck CI and base before the authorized, head-guarded squash merge. Confirm the resulting commit on `main` and compare the merged generated payload with the PR.
7. Verify that Vercel's production alias serves the expected revision, or a later revision that still contains the expected payload. Test the replay summary, motion, manifest, poster, and video as applicable. Check the recorder history and status for verified production. On a second cycle confirm no duplicate assets, a usable publishing branch, and no unresolved work.

**C. Protect and activate after owner sign-off.**

8. Record current settings and obtain owner approval for the final policy. Read-only inspection in 14C.1 showed a public, personal repository, `main.protected=false`, and no listed active rules for `main`. The administrative protection endpoint and automatic branch deletion setting were not available to this inspection. GitHub documents standard protection for public repositories, including on Free. The owner must confirm the account's actual options and reviewer availability. [GitHub protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)
9. Propose a rule matching `main` only with required PRs, an independent approval, stale review dismissal, approval of the latest reviewable push, and required successful GitHub Actions contexts `check`, `Dependency audit`, and `Frontend E2E`. Keep force pushes and branch deletion blocked. Verify that the approved rule covers administrators. Require a current base if the owner confirms the recorder can get fresh exact-revision checks when main moves. Otherwise pause concurrent changes during the pilot and settle base advancement before considering unattended operation. A personal repository cannot assume a dedicated actor bypass list. Keep the present direct-push exception until the pilot succeeds. Pause the recorder during the protection transition instead of introducing a broad bypass.
10. Verify the intended rules and a representative publication through the protected PR route. Retire the direct-push exception only after end-to-end verification. Record the final runtime, mode, authorized identities, and rules.

**Recovery and rollback.**

| Symptom | Operator action |
| --- | --- |
| GitHub CLI or Vercel access unavailable | Pause the pilot. The task account must pass the read-only preflight in its own session. Let the service owner restore approved access. Keep batches pending while Vercel identity is unavailable. |
| Failed CI or stale review | Preserve the branch and commits. Review the exact run and artifacts. Obtain fresh checks and independent review for the current head and base before merging. Stop if a moved base cannot be safely rechecked. |
| Failed push or PR request | Preserve commits and the index. Retry with the same checkout after inspecting the remote head. A landed push should recover the existing PR or create it once. Unexpected refs call for owner review. |
| Closed unmerged PR, conflict, or ambiguous squash | Pause publication. Preserve both tips, staged files and the history file. Reopen or reconcile only after an owner reviews the expected head, resulting main commit, and exact generated blobs. |
| Retained publishing branch | Keep cleanup operator-controlled. GitHub automatic post-merge deletion is an owner setting and applies beyond this recorder. The Git compare-expected-ref mechanism can guard deletion against an advanced tip, while an unguarded API or UI deletion alone cannot. For this pilot, stop all writers, verify there is no replacement PR or new remote head, compare the exact reconciled head with the remote and the retained local ref, and have the owner remove only that stale branch. If exclusive access or identity cannot be established, leave the branch in place and pause. On restart verify the new branch starts from current main. [Git ref lease documentation](https://git-scm.com/docs/git-push) |
| Pending deployment, missing assets, or interruption | Keep the verified merge and pending records. Check Vercel's current alias and reported Git revision. Inspect the expected blobs on main and the affected asset paths. Retry verification after recovery. Later deployments must retain the exact expected generated contents. |
| Rollback to the previous route | Pause new starts and let active work finish. Preserve both checkouts and local history. Reconcile queued and merged batches before the owner restores a previously approved route. After protection is active, direct publishing requires a separate owner decision and applicable permissions. |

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
