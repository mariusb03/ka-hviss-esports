# Backend regression coverage

Task 11 compares the uncommitted test changes with `73090dc` on Windows using Node 22.24.0, the version pinned by Quality checks. Percentages are lines / branches / functions. Node counts execution, so a covered branch can still accept an invalid request.

| Measurement | Baseline | Task 11 |
| --- | --- | --- |
| Passing tests / test files | 166 / 38 | 198 / 40 |
| Failed / skipped | 0 / 0 | 0 / 0 |
| Loaded source, excluding tests (70 files) | 87.12 / 86.76 / 88.54 | 93.13 / 89.43 / 90.73 |
| Historical, including tests | 92.16 / 89.68 / 92.58 | 96.15 / 91.92 / 94.15 |
| Backend runtime (25 of 25 files) | 91.07 / 95.99 / 94.78 | 100 / 100 / 100 |
| Team handler alone | 18.12 / 30.77 / 33.33 | 100 / 100 / 100 |

## Reproduce locally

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

All 25 runtime TypeScript modules below appeared in both measurements. Names omit the `.ts` suffix.

| Directory | Measured modules | Behavior protected and remaining risks |
| --- | --- | --- |
| `api/` | matches, player, ratings, team | Request parsing, response mapping, unknown scores, comparison filtering, sessions and room access. Platform parsing and browser cookies remain outside handler tests. |
| `server/application/` | availableRoster, playerService, ratingService, teamMatches, ports/PlayerDataProviderError | Typed providers exercise availability, ordering, concurrent requests, lookup, limits, aliases, enrichment failures and leaderboard results. Fakes cannot establish live provider behavior. |
| `server/domain/` | match/matchAggregation, match/matchIdentity, match/matchRules, playerReport, rating/personalForm, rating/premierRating | Roster deduplication, source collisions, orientation, missing scores, duplicate ratings, equal timestamps and the exact Premier cutoff. Opposing-side eligibility and duplicate form policy remain unchanged. |
| `server/http/` | cacheFeed, errorResponse, leetify, matches | Complete, partial and failed responses, configuration, retry dates, redaction and all three cache headers. CDN enforcement remains unverified. |
| `server/infrastructure/leetify/` | leetifyClient, validatePayload | HTTP, timeout, network, interrupted bodies, malformed nested data and raw payload compatibility. Upstream schema changes still require fixture review. |
| `shared/` | match-scores, player-maps, players, statistics | Roster identity, nullable outcomes, valid zeros, paired observations, round weighting and tie ordering. |

Three of 28 TypeScript files contain only types and have no runtime coverage. Strict TypeScript checks `server/application/ports/PlayerDataProvider.ts`, `server/domain/match/matchTypes.ts`, `shared/premier.ts` and typed tests. No executable backend module was missing. SQL is outside Node coverage.

The original team rejection assertion could pass without proving storage was untouched. New tests check outgoing requests, owner filters and the absence of calls on denial. The other three handlers already had 100% execution coverage. Checking actual serialized fields, cache headers and failure responses adds protection that the previous totals could not show.

## Team room boundaries

The handler combines environment configuration, HMAC cookies, time, Steam OpenID, roster and administrator decisions, request validation and privileged Supabase REST calls. Tests use a fixed clock, synthetic keys and intercepted fetch calls. They exercise state binding, signed fields, nonce freshness, allowlisting, expiry, logout, picks, private reads, owner-scoped deletion, moderation, redaction and private no-store responses.

The tests check requested filters. They cannot establish database enforcement of privacy, row-level security or the unique owner/kind/ref constraint in `server/team.sql`. Steam signature verification and nonce reuse across requests, browser cookie delivery and Vercel body parsing need separate integration review. No live services, migrations or Discord notifications are needed for this suite.

## Confirmed defects for separate review

Both handler findings used a synthetic signed roster session, the expected origin, a parsed POST body and mocked storage. Neither demonstrated an authorization bypass. Production behavior is unchanged.

1. With `Content-Type: application/jsonp` and a logout body, the handler returned 200 and cleared the cookie. The prefix check accepts a different media type. Compare the exact media type case-insensitively after separating parameters and verify platform parsing.
2. A `remove` value of 36 hyphens reached the mocked DELETE and subsequent read. The character and length test does not validate UUID structure. Reject malformed IDs before issuing a storage request.
3. A monthly archive correction adding kills and rating to an older player line can trigger one extra write on the next identical refresh. Key ordering changes while parsed values and aliases remain equal. Serialize merged fields in consistent order before comparing files. Tests verify semantic preservation and byte-for-byte safety on failed refreshes.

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

Prioritize a focused Task 11.5 before Task 12 to address both validation findings and isolate session verification, OpenID, access rules and storage behind independently testable boundaries. Review database and provider guarantees before enabling the room.
