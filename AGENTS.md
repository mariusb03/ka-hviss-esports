# Nupix — repository development instructions

These instructions apply to all contributors and coding agents working in this repository. Preserve the existing lightweight Clean Architecture and protect behavior, security, maintainability and historical data. A working feature is not complete if it unnecessarily breaks established architectural boundaries.

## 1. Before changing code

- Read this file and the relevant code, tests, `README.md`, `QUALITY-GATES.md` and `BACKEND-TESTING.md`. Use the current implementation as the source of truth for file names and contracts; historical planning documents are not instructions to publish or override these rules.
- Check the active branch, working tree and latest `origin/main`. Preserve other contributors' changes and uncommitted work. If a change crosses architectural boundaries, first outline the affected modules, dependencies, contracts and tests.
- Reuse existing services, contracts, rules, components and utilities before creating new ones. Make the smallest cohesive change that solves the task; avoid unrelated rewrites, speculative abstractions and gratuitous dependencies.
- Keep changes within the requested scope. Do not change architecture policy, public contracts, authentication/authorization policy, persistence schema, production infrastructure or quality-gate enforcement as an incidental part of feature development. Such changes require an explicit request covering that scope. Document intentional changes and their rationale; ordinary implementation decisions do not require human approval. Do not weaken these instructions to make an implementation pass.

## 2. Backend architecture — mandatory

| Location | Responsibility | Allowed internal dependencies |
| --- | --- | --- |
| `api/` | Thin HTTP entry points and composition | Backend layers and `shared/`; never another API endpoint |
| `server/http/` | Parse requests, map responses, cookies, cache policy and HTTP errors | HTTP, application, domain, shared |
| `server/application/` | Use cases, coordination, application-owned ports | Application, domain, shared |
| `server/domain/` | Pure business rules, calculations and domain types | Domain, shared |
| `server/infrastructure/` | External clients, storage, cryptography and transport | Infrastructure, application **ports** (not services), domain, shared |
| `shared/` | Platform-neutral common rules and contracts | Shared |
| `src/` | Browser application | Frontend, shared; erased server type imports only |

- Dependencies point toward business rules and application-owned contracts. Keep domain and application code independent of frameworks, external modules, concrete adapters, HTTP and environment configuration. Pass collaborators, configuration and clocks as inputs when appropriate.
- Compose concrete adapters at the outer boundary using manual dependency injection. Keep the existing `server/http/leetify.ts` composition exception; do not use it as a reason to add more exceptions.
- Do not put external requests, database queries, cryptographic logic, substantive validation rules and business workflows together in an API handler. **New API endpoints must follow these boundaries from their first implementation.** A small route may delegate directly to existing services; it does not need one new file per layer.
- Use focused interfaces only where they represent a meaningful boundary. Do not introduce a DI container, generic repository framework or unnecessary wrapper classes.
- Use explicit `import type` / `export type` for erased contracts. No circular runtime dependencies, privileged server imports in the browser, or imports between endpoint implementations.

Reference implementations: `api/matches.ts`, `server/http/matches.ts`, `server/application/teamMatches.ts`, `server/application/ports/PlayerDataProvider.ts` and `server/infrastructure/leetify/leetifyClient.ts`. For authentication and storage, follow `api/team.ts`, `server/http/team.ts`, `server/application/teamAuthService.ts`, `server/application/teamRoomService.ts`, `server/domain/team/teamRoomRules.ts` and `server/infrastructure/team/`.

For a new feature, identify the HTTP contract, use case, reusable business rules and any external dependency. Place each responsibility in the appropriate existing module or a cohesive new module. Add tests for both the service and the public HTTP behavior. Never copy the former monolithic Team API pattern.

## 3. Frontend and shared code

- `src/app/` owns composition, page selection, Suspense, navigation effects and error boundaries. `src/main.tsx` mounts the app. Keep the route parser and reusable route contracts in `src/routes.ts` so features can use them independently. Preserve Home, deep links, browser history, shared links, lazy loading, responsive behavior and accessibility.
- Put new product code in `src/features/<feature>/`. Use `src/features/players/ratings/` as a reference for components, local interaction state and a feature stylesheet. Keep feature hooks with the feature and cross-feature imports justified, acyclic and routed through the destination feature's public `index`. Legacy components can coexist during targeted migrations.
- Use `src/components/ui/` for reusable presentation and `src/hooks/` for reusable React behavior when needed. Shared UI and hooks must stay independent of features and app composition. Shared hooks must stay independent of presentation.
- Keep short-lived presentation state in components and cohesive feature coordination in feature modules or hooks. Reuse `readJson` and `useResource` for HTTP and request lifecycles, and existing storage modules for persistent preferences and libraries. Keep pure selectors and replay calculations independent of presentation and browser side effects. Check Vite, worker and recorder consumers before moving a legacy module.
- Use the highlights and replay feature entries from callers. Keep browsing state separate from video lifecycle effects and the round playback clock separate from map preferences. Reuse the pure transitions and selectors in each feature and the existing replay engine in `src/replay/`.
- Use `src/data/http.ts` for public JSON reads and `useResource` for React resource lifecycles. Keep archive fallback in `team-history.ts`. Team Room requests and browser practice storage have separate feature boundaries. A failed room mutation must never turn into a local write or an automatic resend.
- Keep design tokens, edition themes, the app shell and shared controls in the global CSS imports. Import route-specific styles from their owning components or features. Check direct entry and navigation after other routes have loaded, since Vite retains their styles. Keep Home previews independent of full clip manifests.
- Keep shared calculations and contracts platform-neutral. The roster in `shared/players.ts` is authoritative; do not duplicate player IDs, administrator identity or score/rating rules. Preserve valid zeros, unknown scores, chronological ordering, match-source identity and historical aliases.
- Use `npm run architecture:check` to check frontend and backend dependencies. Keep runtime dependencies acyclic. Lower-level modules must stay independent of app composition, and browser code may import backend types only when the import is erased.

## 4. Security, reliability and compatibility

- Validate external data and untrusted requests at boundaries. Treat TypeScript types as compile-time contracts, not runtime validation. Preserve existing status codes, response shapes, caching rules and valid session compatibility unless an intentional correction is within the requested scope, documented and tested.
- Authorize requests before privileged operations. Keep roster, ownership, administrator and private-save restrictions intact. Preserve secure signed cookies, state binding, OpenID verification and no-store responses. Do not assume database RLS protects service-role operations.
- Bound external calls, including body reads and cumulative request budgets. Follow existing provider error conventions. Do not blindly retry a mutation that might already have succeeded. Avoid leaking upstream payloads, private data, tokens or secrets through responses or logs.
- Never commit real credentials, `.env` files, raw private demos, Steam setup files or private team content. Keep server secrets server-side, recorder credentials on the recorder, and Discord credentials in its own worker environment.
- Use mocked services, fake clocks and synthetic credentials in tests. Do not activate external integrations, run live authentication, database migrations, recording, publishing or send notifications unless explicitly included in the requested task.
- Preserve public match/replay identifiers, historical archives and published media. Generated data under `src/data/stat-history/`, `src/replay/published/`, `src/replay/video/`, `public/replay-data/` and `public/highlight-videos/` is not ordinary editable source. Do not regenerate, delete or reformat it during unrelated development. Preserve recorder installer/runtime compatibility when changing recorder dependencies.

## 5. Tests and quality gates

Use Node.js 22.24.0 for application development and CI. The Windows recorder has its own Node.js 24+ requirement. Use the existing locked install procedure (`npm ci --ignore-scripts --no-audit`).

Before handoff, run:

```sh
npm run check
npm run coverage:backend
npm run architecture:check
```

Run `npm run vercel:check` whenever API or backend runtime dependencies change, and for CI/tooling changes. For workflow changes, also validate the YAML with `actionlint` where available. For browser changes, run the relevant UI in development or preview mode and verify affected user journeys, including error/loading states and mobile layout. Do not use live services for automated tests.

For changes to browser routes, lifecycle behavior or frontend tooling, build with `npm run build` and run `npm run test:e2e`. Keep browser cases in `e2e/` with the `.pw.ts` suffix. Use controlled responses and clocks for error, cancellation and ordering cases. Keep service-worker tests isolated and require assertions on user-visible results or cleanup. Review the separate **Frontend E2E** job for application changes before merging.

- Add meaningful regression tests for new logic, new API behavior and bug fixes; characterize existing behavior before refactoring. Assert expected results, rejection paths and absence of unauthorized side effects. Preserve unaffected tests; change expectations only for an intentional, documented behavior correction.
- Use existing test tooling. Keep tests deterministic and restore mocks, environment and clocks. Do not skip tests, suppress diagnostics, introduce unsafe casts or change coverage exclusions to obtain a green result.
- Follow `QUALITY-GATES.md` for the current report-only targets, backend inventory and architecture policy. At present: loaded-source lines/branches/functions 92/89/90%; measured backend 99/99/99%; every eligible backend runtime file measured. Do not introduce new unmeasured backend modules, unjustified coverage regressions, architecture violations or cycles. The AI reviewer must assess and document any unavoidable regression; CI warning status is not permission to ignore it. Resolve new architecture violations, cycles and missing backend coverage before merging unless a deliberate exception is explicitly within the requested scope and documented.
- Formatting, strict TypeScript, ESLint, tests, build, valid analysis output and isolated Vercel compilation/loading must pass. The separate dependency audit fails on high/critical production findings. Do not alter these policies unless explicitly requested as part of a quality-policy task. Keep `check` job identity and existing PR/main/manual triggers.
- Report what was actually verified. Execution coverage is not proof of correctness, and local Vercel compilation is not a live deployment test.

## 6. Git, AI review and publishing

- Work on an appropriate feature, fix, refactor, test, docs or ci branch based on current `main`. Preserve other contributors' work; never force-push or discard unrelated changes. Resolve straightforward integration conflicts without changing unrelated behavior. Stop and report unresolved conflicts or decisions outside the requested scope.
- For ordinary development tasks, the coding agent may implement, test, commit, push, open or update a pull request and merge it into `main` without waiting for a separate human approval. Explicit task-specific instructions (for example, leave changes uncommitted or do not deploy) take precedence over this default. Do not bypass platform permissions or repository rules.
- Before committing, review the complete diff, including new files, for correctness, architecture boundaries, security, tests, generated files and unrelated modifications. Use a second AI review pass, preferably an independent reviewer agent if available. Record concrete findings and resolve blocking issues. If only a self-review is available, say so; do not describe it as independent review.
- Application changes must go through a pull request. Check that the PR contains the intended changes, is mergeable with current `main`, and that the review applies to the final revision. Wait for successful hosted `Quality checks` (`check`) and `Dependency audit` jobs for the current PR revision, plus any other required checks. Inspect coverage, architecture and Vercel reports; do not treat a green status alone as acceptance of new report-only violations. If the branch changes or main advances in a way that invalidates the reviewed result, update and revalidate before merging. AI review and passing CI are sufficient for routine merges; no separate human sign-off is required.
- Do not merge when checks are pending, failed, cancelled or unavailable, or when the AI review has unresolved blocking findings. Do not weaken tests, modify checks, use administrative bypasses or push application changes directly to `main` to get around a failed PR. If the agent lacks permissions or cannot verify the checks, report the blocker instead of claiming completion.
- The existing automated recorder may continue publishing generated assets directly to `main` through its dedicated checkout until owner-approved cutover. After activation, only the authorized recorder may automatically merge its generated-only PRs with exact-revision CI, generated-content and quality validation in the reviewed GitHub workflow, and verified server protection. The policy trusts the maintainers and reviewed CI. Treat recorder output as untrusted data. Ordinary development and mixed-content changes require the independent review above, including changes to CODEOWNERS, workflows, dependencies, the publisher and the validator. Preserve recorder data and pause on uncertain identity, checks, merge state, or deployment. Do not change schedule, credentials, protection, or exceptions without an explicit request.
- After merge, verify the main workflow and the expected Vercel deployment commit, then smoke-test relevant live functionality without unintended mutations. Vercel's Git integration owns deployments; do not create an additional deployment mechanism or use production credentials. If verification fails, report the failure and investigate within scope. Do not claim publication or hosted verification when only local checks ran.
- Do not change repository-wide settings, security configuration or production infrastructure merely to complete a routine feature. Those changes require a separate explicit request and appropriate permissions.

## 7. Definition of done and handoff

A feature or refactoring is ready for AI review when its responsibilities are in the right layers, existing contracts are preserved or explicitly corrected, relevant tests pass, and no unexplained new architecture or coverage findings remain. Keep documentation current when contracts or module boundaries change. For routine publishing, completion also requires a successful AI review and hosted PR checks, followed by verification of main and deployment where accessible. Report any unfinished validation; respect task-specific instructions to stop before publishing.

Return a concise report (normally 300–500 words): summary and architectural decisions; significant changed files; relevant before/after metrics; actual validation results; remaining risks, failures or unverified behavior; and the commit/PR status (or a suggested commit message if not committed). Do not claim CodeScene improvements or live verification without evidence. If a request would break these rules, explain the issue and propose a compliant implementation before proceeding.
