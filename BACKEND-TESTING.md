# Backend regression coverage

Task 11 compared its test changes with `73090dc` on Windows using Node 22.24.0, the version pinned by Quality checks. Percentages are lines / branches / functions. Coverage records execution. The assertions establish which behaviors the tests verify.

| Measurement | Baseline | Task 11 |
| --- | --- | --- |
| Passing tests / test files | 166 / 38 | 198 / 40 |
| Failed / skipped | 0 / 0 | 0 / 0 |
| Loaded source, excluding tests (70 files) | 87.12 / 86.76 / 88.54 | 93.13 / 89.43 / 90.73 |
| Historical, including tests | 92.16 / 89.68 / 92.58 | 96.15 / 91.92 / 94.15 |
| Backend runtime (25 of 25 files) | 91.07 / 95.99 / 94.78 | 100 / 100 / 100 |
| Team handler alone | 18.12 / 30.77 / 33.33 | 100 / 100 / 100 |

## Reproduce locally

Task 11.6 adds `npm run coverage:backend`. It reports both scopes with the
runtime inventory from one Node test execution. See [Quality gates](QUALITY-GATES.md)
for measurement and policy details. The manual commands below remain useful
for comparing the original Task 11 measurements.

Run from the repository root with locked dependencies installed and service credentials unset. The last two commands measure the backend and list loaded sources respectively.

```sh
npm run check
npm run coverage
npm run coverage:historical
node --test --experimental-test-coverage "--test-coverage-include=api/**" "--test-coverage-include=server/**" "--test-coverage-include=shared/**"
node --test --experimental-test-coverage "--test-coverage-exclude=tests/**" --test-reporter=lcov
```

Compare unique LCOV `SF:` paths relative to the repository root, using forward slashes, with the entire source tree under `api/`, `server/` and `shared/`. Investigate any missing runtime file before interpreting percentages. Include newly added executable modules even if no test imports them. The source-only command also includes loaded scripts and frontend calculations. Neither it nor the historical command measures the whole repository.

## Backend inventory and risk

All 25 runtime TypeScript modules below appeared in both Task 11 measurements. Names omit the `.ts` suffix.

| Directory | Measured modules | Behavior protected and remaining risks |
| --- | --- | --- |
| `api/` | matches, player, ratings, team | Request parsing, response mapping, unknown scores, comparison filtering, sessions and room access. Platform parsing and browser cookies remain outside handler tests. |
| `server/application/` | availableRoster, playerService, ratingService, teamMatches, ports/PlayerDataProviderError | Typed providers exercise availability, ordering, concurrent requests, lookup, limits, aliases, enrichment failures and leaderboard results. Fakes cannot establish live provider behavior. |
| `server/domain/` | match/matchAggregation, match/matchIdentity, match/matchRules, playerReport, rating/personalForm, rating/premierRating | Roster deduplication, source collisions, orientation, missing scores, duplicate ratings, equal timestamps and the exact Premier cutoff. Opposing-side eligibility and duplicate form policy remain unchanged. |
| `server/http/` | cacheFeed, errorResponse, leetify, matches | Complete, partial and failed responses, configuration, retry dates, redaction and all three cache headers. CDN enforcement remains unverified. |
| `server/infrastructure/leetify/` | leetifyClient, validatePayload | HTTP, timeout, network, interrupted bodies, malformed nested data and raw payload compatibility. Upstream schema changes still require fixture review. |
| `shared/` | match-scores, player-maps, players, statistics | Roster identity, nullable outcomes, valid zeros, paired observations, round weighting and tie ordering. |

The Task 11 inventory contained three type-only files. Strict TypeScript checks `server/application/ports/PlayerDataProvider.ts`, `server/domain/match/matchTypes.ts`, `shared/premier.ts` and typed tests. SQL is outside Node coverage.

The original team rejection assertion could pass without proving storage was untouched. New tests check outgoing requests, owner filters and the absence of calls on denial. The other three handlers already had 100% execution coverage. Checking actual serialized fields, cache headers and failure responses adds protection that the previous totals could not show.

## Team API after Task 11.5

The local baseline came from `4a7d6ce` on Node 22.24.0. The branch includes Task 11. The newer `origin/main` commit contains replay and highlight assets.

| Measurement | Branch baseline | Task 11.5 |
| --- | --- | --- |
| Passing tests / test files | 198 / 40 | 208 / 41 |
| Loaded source, excluding tests | 93.13 / 89.40 / 90.73 | 93.37 / 89.78 / 91.10 |
| Historical, including tests | 96.15 / 91.90 / 94.15 | 96.33 / 92.26 / 94.44 |
| Backend runtime coverage | 100 / 100 / 100 | 100 / 100 / 100 |
| Backend runtime files measured / eligible | 25 / 25 | 34 / 34 |

All Team runtime modules measured 100% for lines, branches and functions. The nine new executable files are `teamAuthService.ts`, `teamRoomService.ts`, `TeamUpstreamError.ts`, `teamRoomRules.ts`, `server/http/team.ts`, `signedSession.ts`, `steamOpenIdClient.ts`, `supabaseTeamRoom.ts` and `upstream.ts`. The eligible runtime inventory has no gaps. `TeamAuth.ts` and `TeamRoomRepository.ts` bring the total to five type-only files checked by TypeScript.

`api/team.ts` reads server configuration and composes the route. `server/http/team.ts` handles requests, cookies, redirects, caching and public errors. The application services coordinate authentication and room access through `TeamSessions`, `TeamIdentityProvider` and `TeamRoomRepository`. Pure domain rules enforce roster membership, moderation and prediction constraints. The roster defines the existing administrator Steam ID once. The infrastructure adapters implement HMAC, direct Steam verification and Supabase queries.

- The previous prefix match accepted `application/jsonp` with a parsed body. Team writes now require `application/json`, case-insensitively, and accept media-type parameters such as charset. Unsupported media types receive 403 before any mutation.
- A 36-hyphen deletion ID previously reached Supabase. Deletion now requires the canonical UUID shape in either hex case without a version restriction. A supplied malformed identifier receives 403 before storage, including non-string values that previously fell through to creation.
- HMAC-SHA256, the cookie name and attributes, the wire format, the ten-minute state lifetime and the seven-day session lifetime carry forward. Verification rejects extra segments and malformed or unsafe expiry values. The callback requires state to match the signed cookie and the actual callback parameters.
- An eight-second upstream deadline covers Steam verification, Supabase fetches and body reads. Mutations and subsequent reads share the same deadline. Expiry returns the existing generic 503, which can occur after a mutation reaches storage. Mutation requests are sent once. A rejected Steam verification still returns 403.
- Supabase reads and deletes use encoded query parameters with the original owner, visibility, prediction, ordering and limit filters. Responses retain `Cache-Control: private, no-store` and explicitly set both shared-cache headers to `no-store`. Unexpected local failures log a static message.

Tests use synthetic keys, a fixed clock, typed application fakes and intercepted fetch calls. They verify allowed and denied operations and the exact filters sent to storage. Database enforcement of privacy, grants and the unique owner/kind/ref constraint in `server/team.sql` remains unverified. Live Steam responses, browser cookie delivery, Vercel's body parser and deployed execution limits require separate validation.

The nonce check bounds timestamp freshness. The application has no shared record of consumed nonces and relies on direct Steam verification for provider-side nonce reuse handling. Review a persistent nonce record if the application needs independent replay protection. Logout clears the browser cookie. Copies of valid session cookies can remain usable through expiry because the system has no server-side revocation list. [OpenID 2.0, section 11.3](https://openid.net/specs/openid-authentication-2_0.html)

The room still requires `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `NUPIX_SESSION_SECRET`, with a minimum secret length of 32 characters. Use a randomly generated production secret and keep it and the service-role key in server settings. The trusted origin remains `https://nupix.vercel.app`. A future preview environment should have a separately configured trusted origin, secret and storage.

## Deferred archive issue

A monthly archive correction adding kills and rating to an older player line can trigger one extra write on the next identical refresh. Key ordering changes while parsed values and aliases remain equal. Task 14 is the place to make serialization consistent. Tests verify semantic preservation and byte-for-byte safety on failed refreshes.

## Archive, recorder and independent calculations

Archive fixtures use temporary directories. Tests check cross-month corrections, historical public IDs, replay and highlight lookup, incomplete scores, recorder metadata and blocked teammate lookups. Replay tests simulate decoder events and exercise real round tracking and motion aggregation. Prediction timing, missing evidence, UTC session boundaries and season summaries supplement existing career, coaching and tactical calculations.

| Loaded script | Final line coverage | Remaining boundary |
| --- | ---: | --- |
| archive-match-stats.mjs | 100% | Filesystem failures and repeated writes |
| steam-matches.mjs | 100% | Live Steam responses |
| steam-teammates.mjs | 65.82% | Authentication and synchronization |
| record-highlight.mjs | 31.42% | Native capture and process control |
| replay-publisher.mjs | 67.91% | Real publishing and filesystem integration |
| dashboard-archive-plugin.ts | 94.83% | Vite integration |

Unloaded scripts are `manage-steam-teammates.mjs`, `steam-sync.mjs`, `team-discord.mjs`, `replay-competition-plugin.ts` and `ci/report-npm-audit.mjs`. PowerShell, VBS and Python helpers, binary demo decoding and live recording or publishing are outside these measurements.

## Proposed coverage policy

Keep the existing source coverage and dependency audit artifacts. Start with report-only minimums of **92 / 89 / 90** for loaded source and **99 / 99 / 99** for the backend. These leave about 0.4–1.2 percentage points below observed results for small changes. Report missing runtime modules separately so deleting an import cannot silently improve the apparent result. Keep historical coverage for comparison only.

Confirm stability on repeated Ubuntu runs with the pinned Node version before seeking approval for any blocking check. Node supports `--test-coverage-lines`, `--test-coverage-branches` and `--test-coverage-functions`. No workflow or gate changed here.

For Task 11.6, propose report-only checks for dependency direction, cycles and runtime coverage inventory, and confirm the report on Ubuntu with the pinned Node version. Review database and provider guarantees before enabling the room.
