# Quality checks

GitHub Actions runs **Quality checks** for a PR targeting `main` when it opens,
reopens or receives new commits, for every push to `main`, and on manual
dispatch. Removing development-branch push runs drops the duplicate check for
an open PR update. For a normal PR revision that is then merged, expect one PR
run and one main run instead of the previous development push, PR and main
runs. A branch without a PR has no automatic run. PRs are grouped by ref for
concurrency. Main and manual runs have individual groups. Main pushes, including
recorder pushes, apply the same checks. [GitHub Actions workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)

## Run locally

Use Node 22.24.0 and `npm ci --ignore-scripts --no-audit`.

```sh
npm run check
npm run coverage:backend
npm run architecture:check
npm run vercel:check
node --test tests/quality-tools.test.mjs
actionlint .github/workflows/quality.yml
```

## Frontend E2E

The **Frontend E2E** job installs the locked Playwright Chromium revision and
its Linux libraries. It builds for production and runs desktop and mobile
checks against Vite preview. A separate development project exercises mounted
components in React Strict Mode and checks development diagnostics.

Run `npm exec --offline -- playwright install chromium`, `npm run build` and
`npm run test:e2e` locally. Add `--with-deps` to installation on fresh Ubuntu.
The suite owns ports 4173 and 4174. Each case uses an isolated browser context,
with synthetic API responses and external requests blocked. The offline case
enables the service worker independently and verifies its navigation fallback
and recovery. The service worker does not maintain an offline asset cache.

Failures fail the job with zero automatic retries. The job publishes Playwright
counts and elapsed time and retains the HTML report, traces and screenshots
on browser failures for 14 days. Use `npm run test:e2e:report` for the local
report. Playwright results do not contribute to the Node coverage figures below.

Prettier, strict TypeScript, ESLint, tests, frontend build and Vercel Function
validation fail the `check` job on tool failure. The separate dependency audit
fails on high or critical production findings, registry errors or malformed
reports. Full dependency-tree findings are informational.

## Coverage and architecture policy

The experimental recorder checks the `quality.yml` PR run for the current
head and base. Its recorder-branch PR run name records the PR number and synthetic test-merge
SHA so the recorder can match the run even when the Actions API reports the
branch head SHA. The recorder checks the exact run attempt for `check`,
`Dependency audit`, and `Frontend E2E`. Older runs without the test-merge SHA
in their names require a current run. Job success does not approve report-only
findings. The independent reviewer inspects `quality-reports`, and an
authorized operator records the exact revision and attempt before manual
merge. [Recorder review procedure](README.md#recorder-publishing-modes)

Automatic recorder merge adds an independent GitHub App check named
`Recorder publication policy`, required from that App by the active main
ruleset. Its JSON check summary (version 1) binds the PR `number`, `head`,
`base`, `synthetic`, Actions `run` and `attempt`, recorder `actor`, main
`ruleset` and `rulesUpdatedAt`, and `destinationRuleset` and
`destinationRulesUpdatedAt`. It independently verifies `noBypasses`,
`recorderCannotBypassDestinations`, `singleRecorderWriter`, `generatedOnly`,
and `developmentReviewProtected`. It must read the exact current
`quality-reports` artifact, verify its digest and attempt, and include its
`artifact` ID and digest alongside the parsed `coverage` and `architecture`
reports. The recorder matches that artifact against GitHub's metadata and
checks all current coverage targets, backend inventory and architecture
findings again. A green Actions conclusion or a candidate-controlled check
cannot supply this evidence. The App must run independently of PR source and
validate historical data preservation, media signatures and asset references
as well as generated paths and modes. Its credential and implementation
require separate owner approval. Give the App read access to repository and
PR data and Actions artifacts, plus the permission to publish its own check.
It should update one check run per synthetic merge when a workflow attempt
changes. A rule record that hides bypass actors needs an owner-verified
snapshot tied to the reported ruleset revision. The recorder requires no
ruleset write access. [GitHub check-run API](https://docs.github.com/en/rest/checks/runs) · [Artifact identity](https://docs.github.com/en/rest/actions/artifacts)

| Report-only target | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| Loaded source | 92% | 89% | 90% |
| Measured backend | 99% | 99% | 99% |

Inventory aims to measure every executable backend file. The report discovers
modules under `api/`, `server/` and `shared/`, checks TypeScript's emitted
statements and lists eligible, measured, missing, type-only and excluded files.
Declaration files and non-source files such as SQL are listed with their
exclusion reasons. Mixed declarations and side-effect imports count when the
compiler emits runtime code. Identical duplicate records count once.

One Node test execution emits TAP and structured coverage counters. Totals are
weighted by covered and total lines, branches and functions before rounding.
Loaded-source coverage excludes `tests/**` and only describes loaded files.
Backend percentages describe measured eligible files, with missing modules
reported separately. This uses the same counters as the Node TAP summary and
does not parse rounded values or use LCOV's format-specific records. The
existing `npm run coverage` and `npm run coverage:historical` commands remain
available. Historical results include test files for comparison.
[Node test reporters](https://nodejs.org/download/release/v22.17.0/docs/api/test.html)

The architecture check resolves imports using the API and frontend TypeScript
configurations. Domain code can depend on domain and shared code. Application
code may also use its ports and services. Infrastructure may implement ports
and depend on domain and shared code. HTTP maps application results, with
`server/http/leetify.ts` allowed to initialize its existing adapter. API routes
own composition and may use the backend layers, while endpoint-to-endpoint
imports are flagged. Shared modules stay independent of server and UI code.
Browser modules may import server types when TypeScript erases the import.

For frontend boundaries, only `src/main.tsx` and app modules may import
`src/app/`. Feature modules can use their own components, shared UI and hooks,
and legacy reusable data or replay utilities. Between feature directories, use
the target feature's `index`. Shared UI in `src/components/ui/` stays independent
of features and legacy presentation. Shared hooks in `src/hooks/` stay independent
of features and presentation. The analyzer also guards explicitly designated
pure modules from UI and React imports. This initial set is `src/routes.ts`,
`src/data/rating-chart.ts` and `clock.ts`, `motion.ts` and `playback.ts` under
`src/replay/`. Legacy data and replay directories also contain browser integration,
so the analyzer does not apply a blanket purity rule to those directories.

The runtime graph includes source imports, re-exports and literal dynamic
imports. Explicit `import type` and `export type` relationships do not form
runtime edges. Under `verbatimModuleSyntax` an inline type-only specifier can
still emit an empty import with side effects. Generated data, assets, npm
packages, declarations and the three known Vite virtual modules are outside
the graph. The check reports cycle chains found during traversal. It does not
enumerate every possible path in a strongly connected group. Computed imports
are reported as analysis limitations. Unresolved imports fail analysis.

The Task 11.6 Windows run passed 215 tests with zero failures or skips. Loaded
source measured 93.55% lines, 89.26% branches and 91.45% functions in the
combined report. All 34 eligible backend modules measured 100% on all three
metrics. Five modules are type-only, and one SQL file is outside runtime
coverage. A separate source-only run measured 89.22% branches. The combined
report matched the TAP totals from the same execution.

Coverage shortfalls, missing modules, dependency direction and detected cycles
produce annotations and summaries in report-only mode. The existing ESLint
rules still apply. Failed tests, absent
or malformed required coverage output and analysis failures remain blocking.
After explicit review, append `-- --enforce` to either coverage or architecture
command to preview enforcement locally. Review results on repeated Ubuntu runs
and agree on a baseline before adding the flag in CI. Task 12A split the former
`Tactics.tsx` cycle into `Parallel → ReplayMap → Chalk`. The runtime graph
continues to check these modules.

## Artifacts and Vercel

- `source-coverage` contains the TAP log and source coverage table.
- `quality-reports` contains `coverage.json`, `architecture.json` and
  `vercel-functions.json` from completed steps.
- `dependency-audit` contains the production and full npm audit reports.

Reports are retained for 14 days. The Vercel check uses the installed
`@vercel/node` builder in disposable directories, enables fatal TypeScript
diagnostics and loads each compiled default handler. It skips package
installation and the frontend build during this check. ESLint and the
architecture report check source boundaries. The Vercel check does not invoke
handlers or verify hosted runtime configuration and deployment behavior.

## Repository security

The repository is public and eligible for GitHub CodeQL default setup. The
connected account lacks repository administration access and the security
settings were unavailable. There is no checked-in CodeQL workflow. An
administrator should go to **Settings → Advanced Security → CodeQL analysis**.
If default setup is active, keep it and confirm JavaScript/TypeScript and recent
PR and main scans under **Security and quality → Code scanning**. If it is
inactive, select **Set up → Default**, select JavaScript/TypeScript and click
**Enable CodeQL** after approval. Use one setup. Confirm successful scans
before treating the scanner as operational. Scan findings and scanner failures
are separate outcomes. [GitHub CodeQL default setup](https://docs.github.com/en/code-security/how-tos/find-and-fix-code-vulnerabilities/configure-code-scanning/configure-code-scanning)

GitHub provides automatic scanning for public repositories. Repository alert
settings and push protection could not be verified. In **Settings → Advanced
Security**, an administrator can enable **Secret Protection** and **Push
protection** after approval. Keep Leetify, Supabase and session secrets in server
settings. Keep Steam and recorder configuration on the recorder and Discord
tokens with the worker. The standard local environment filenames are ignored
by Git. Provider patterns may miss custom secrets such as session HMAC keys.
If native coverage is inadequate, evaluate a separate Gitleaks scan locally
with reviewed patterns and redacted output before enabling a hosted check.
[GitHub secret scanning](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/detect-secret-leaks/enable-secret-scanning) · [Push protection](https://docs.github.com/en/code-security/how-tos/secure-your-secrets/prevent-future-leaks/enable-push-protection)

Checkout, Node setup and artifact upload use the full commit SHA resolved from
each official upstream v7.0.0 tag. All three jobs use read-only repository access
and checkout leaves credentials unpersisted. There is no deployment step or
privileged PR trigger.

## Hosted verification and recorder

On authorized PRs, verify `check`, **Frontend E2E** and **Dependency audit**
on Ubuntu. Review the summaries and report artifacts, including browser
diagnostics when available. After merge, verify main validation including a normal recorder push
when one occurs. Vercel's Git integration controls deployment separately.
Repository-wide gate enforcement and branch protections require approval.
Task 14 should review recorder publishing before introducing PR-only rules.
