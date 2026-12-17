import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { recorderAutoMergeSettings } from "../scripts/publishing-auto-merge.mjs";
import {
  preparePublisher,
  publishStaged,
  recorderPublishingMode,
  stageReview,
  publishedReviews,
  stageStats,
} from "../scripts/replay-publisher.mjs";

const repository = "mariusb03/ka-hviss-esports";
const origin = `https://github.com/${repository}.git`;
const branch = "recorder/publish";
const ref = `refs/heads/${branch}`;
const main = "refs/heads/main";
const generatedId = "3930dd05-9489-4b53-9f0d-a64dab51a904";
const report = `src/replay/published/${generatedId}.json`;
const exists = (path) =>
  access(path).then(
    () => true,
    () => false,
  );

const machine = { actor: 22, app: 321, ruleset: 65, destinations: 66 };
const artifactDigest = "sha256:" + "f".repeat(64);
const policyName = "Recorder publication policy";
const observedAt = "2026-12-18T12:01:00Z";
const jobs = ["check", "Dependency audit", "Frontend E2E"];

function policyMock({ endpoint, args, method, remote, requests, changes }) {
  const active = requests.find((pull) => pull.state === "open");
  const prefix = `repos/${repository}`;
  const ruleset = {
    id: machine.ruleset,
    source: repository,
    target: "branch",
    enforcement: "active",
    updated_at: observedAt,
  };
  const scoped = (type, parameters) => ({
    type,
    parameters,
    ruleset_id: machine.ruleset,
    ruleset_source: repository,
  });
  if (endpoint === "user") return { id: machine.actor };
  if (endpoint === prefix)
    return {
      id: 1366718211,
      full_name: repository,
      default_branch: "main",
      allow_squash_merge: true,
      delete_branch_on_merge: true,
      permissions: { admin: false, maintain: false, push: true },
    };
  if (endpoint.startsWith(`${prefix}/rules/branches/main`))
    return [
      scoped("pull_request", {
        require_code_owner_review: true,
        required_approving_review_count: 0,
        dismiss_stale_reviews_on_push: true,
      }),
      scoped("required_status_checks", {
        strict_required_status_checks_policy: !changes.loose,
        required_status_checks: [
          ...jobs.map((context) => ({ context, integration_id: 15368 })),
          { context: policyName, integration_id: machine.app },
        ],
      }),
      scoped("deletion"),
      scoped("non_fast_forward"),
    ];
  if (endpoint === `${prefix}/rulesets/${machine.ruleset}`) return ruleset;
  if (endpoint === `${prefix}/rulesets/${machine.destinations}`)
    return {
      ...ruleset,
      id: machine.destinations,
      conditions: {
        ref_name: {
          include: ["~ALL"],
          exclude: [main, changes.noDestinationGuard ? "refs/heads/unrelated" : ref],
        },
      },
      rules: [{ type: "update" }],
    };
  if (!active) return undefined;
  const head = active.head.sha;
  const base = remote("rev-parse", main);
  if (endpoint === `${prefix}/pulls/${active.number}/merge`) {
    assert.equal(method, "PUT");
    assert.deepEqual(args.slice(6), ["-f", `sha=${head}`, "-f", "merge_method=squash"]);
    changes.merges = (changes.merges ?? 0) + 1;
    const merged = remote("commit-tree", `${ref}^{tree}`, "-p", main, "-m", "Server squash");
    remote("update-ref", main, merged);
    remote("update-ref", "-d", ref);
    Object.assign(active, { state: "closed", merged: true, merged_at: observedAt, merge_commit_sha: merged });
    if (changes.lostMergeResponse) throw new Error("Fixture lost merge response");
    return { merged: true, sha: merged };
  }
  if (endpoint === "graphql") {
    if (args[7].startsWith("query=mutation")) {
      changes.readied = (changes.readied ?? 0) + 1;
      active.draft = false;
      return { data: { markPullRequestReadyForReview: { pullRequest: { id: active.node_id, isDraft: false } } } };
    }
    return {
      data: {
        repository: {
          pullRequest: {
            id: active.node_id,
            headRefOid: head,
            baseRefOid: base,
            isDraft: active.draft,
            reviewDecision: changes.reviewDecision ?? null,
            mergeStateStatus: active.draft ? "DRAFT" : "CLEAN",
          },
        },
      },
    };
  }
  if (!endpoint.includes("/actions/") && !endpoint.includes("/check-runs?")) return undefined;
  const synthetic = remote("rev-parse", `refs/pull/${active.number}/merge`);
  if (endpoint.endsWith("/actions/workflows/quality.yml/runs"))
    return {
      workflow_runs: [
        {
          id: 99,
          run_attempt: 1,
          run_started_at: observedAt,
          head_sha: head,
          status: "completed",
          conclusion: changes.ciConclusion ?? "success",
          repository: { full_name: repository },
          head_repository: { full_name: repository },
          head_branch: branch,
          event: "pull_request",
          pull_requests: [],
          display_title: `Quality checks PR ${active.number} ${synthetic}`,
          path: ".github/workflows/quality.yml",
        },
      ],
    };
  if (endpoint.includes("/attempts/1/jobs?"))
    return {
      jobs: jobs.map((name) => ({
        name,
        run_id: 99,
        head_sha: synthetic,
        status: "completed",
        conclusion: "success",
      })),
    };
  if (endpoint.includes("/artifacts?"))
    return {
      total_count: 1,
      artifacts: [
        {
          id: 9,
          digest: artifactDigest,
          name: "quality-reports",
          workflow_run: {
            id: 99,
            head_sha: head,
            repository_id: 1366718211,
            head_repository_id: 1366718211,
            head_branch: branch,
          },
          expired: false,
          created_at: observedAt,
        },
      ],
    };
  assert.ok(endpoint.includes(`commits/${synthetic}/check-runs?app_id=${machine.app}`));
  const metrics = Object.fromEntries(
    ["lines", "branches", "functions"].map((key) => [key, { covered: 100, total: 100, percent: 100 }]),
  );
  const proof = {
    version: 1,
    number: active.number,
    head,
    base,
    synthetic,
    run: 99,
    attempt: changes.staleProof ? 2 : 1,
    actor: machine.actor,
    ruleset: machine.ruleset,
    rulesUpdatedAt: observedAt,
    destinationRuleset: machine.destinations,
    destinationRulesUpdatedAt: observedAt,
    recorderCannotBypassDestinations: true,
    noBypasses: true,
    generatedOnly: true,
    singleRecorderWriter: true,
    developmentReviewProtected: true,
    artifact: { id: 9, digest: artifactDigest },
    coverage: {
      counts: { passed: 278, tests: 278, failed: 0, cancelled: 0, skipped: 0, todo: 0 },
      warnings: [],
      source: metrics,
      backend: metrics,
      inventory: { runtime: ["api/team.ts"], measured: ["api/team.ts"], missing: [] },
    },
    architecture: {
      modules: 212,
      violations: changes.reportFinding ? ["fixture"] : [],
      cycles: [],
      unsupported: [],
      unresolved: [],
    },
  };
  return {
    total_count: 1,
    check_runs: [
      {
        name: policyName,
        head_sha: synthetic,
        app: { id: changes.untrustedApp ? 15368 : machine.app },
        status: "completed",
        conclusion: "success",
        output: { summary: JSON.stringify(proof) },
      },
    ],
  };
}

async function fixture(t) {
  const home = await mkdtemp(join(tmpdir(), "nupix-pull-request-test-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const legacy = join(home, "publisher");
  const work = join(home, "publisher-pr");
  const bare = join(home, "origin.git");
  const git = (cwd, ...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Recorder fixture",
        "-c",
        "user.email=recorder@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  git(home, "init", "--quiet", "--initial-branch=main", legacy);
  await mkdir(join(legacy, "src", "replay", "published"), { recursive: true });
  await writeFile(join(legacy, report), '{"rounds":[]}\n');
  git(legacy, "add", ".");
  git(legacy, "commit", "--quiet", "-m", "Baseline");
  git(legacy, "update-ref", "refs/remotes/origin/main", "HEAD");
  git(home, "clone", "--quiet", "--bare", legacy, bare);
  const remote = (...args) => git(bare, ...args);
  const local = (...args) => git(work, ...args);
  const requests = [];
  const events = [];
  const pushes = [];
  const syntheticRefs = new Map();
  const changes = {
    failedCreations: 0,
    createResponseLost: false,
    missingGh: false,
    beforePush: undefined,
    pushUrl: origin,
  };
  let createAttempts = 0;
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  t.mock.method(console, "warn", () => {});

  function run(command, args, { cwd = home } = {}) {
    if (command === "gh") {
      if (changes.missingGh) throw Object.assign(new Error("missing"), { code: "ENOENT" });
      assert.equal(cwd, work);
      const method = args[4];
      const endpoint = args[5];
      if (changes.auto) {
        const mocked = policyMock({ endpoint, args, method, remote, requests, changes });
        if (mocked !== undefined) return JSON.stringify(mocked);
      }
      if (endpoint.endsWith("/actions/workflows/quality.yml/runs")) return '{"workflow_runs":[]}';
      if (endpoint.startsWith(`repos/${repository}/pulls/`)) {
        const pull = requests.find((pull) => pull.number === Number(endpoint.split("/").at(-1)));
        return JSON.stringify({ ...pull, base: { ...pull.base, sha: remote("rev-parse", main) } });
      }
      assert.deepEqual(args.slice(0, 6), [
        "api",
        "--hostname",
        "github.com",
        "--method",
        method,
        `repos/${repository}/pulls`,
      ]);
      assert.ok(args.includes("base=main"));
      if (method === "GET") {
        assert.ok(args.includes(`head=${repository.split("/")[0]}:${branch}`));
        return JSON.stringify([requests]);
      }
      assert.equal(method, "POST");
      assert.ok(args.includes(`head=${branch}`));
      assert.ok(args.includes("draft=true"));
      createAttempts++;
      if (changes.failedCreations > 0) {
        changes.failedCreations--;
        throw new Error("Fixture creation failed.");
      }
      assert.ok(!requests.some((pull) => pull.state === "open"));
      const pull = {
        number: requests.length + 1,
        state: "open",
        draft: true,
        user: { id: machine.actor },
        node_id: `PR_fixture${requests.length + 1}`,
        mergeable: true,
        head: { ref: branch, sha: remote("rev-parse", ref), repo: { full_name: repository } },
        base: { ref: "main", repo: { full_name: repository } },
      };
      requests.push(pull);
      if (changes.createResponseLost) throw new Error("Fixture creation response lost.");
      return JSON.stringify(pull);
    }
    assert.equal(command, "git");
    if (args[0] === "remote") return args.includes("--push") ? changes.pushUrl : origin;
    if (args[0] === "fetch" && args.at(-1).startsWith("refs/pull/")) {
      const pr = args.at(-1);
      const pair = `${remote("rev-parse", main)}/${remote("rev-parse", ref)}`;
      if (!syntheticRefs.has(pair))
        syntheticRefs.set(
          pair,
          remote("commit-tree", `${ref}^{tree}`, "-p", main, "-p", ref, "-m", "Synthetic PR merge"),
        );
      remote("update-ref", pr, syntheticRefs.get(pair));
    }
    if (args[0] === "clone") {
      assert.equal(args.at(-2), origin);
      assert.equal(args.at(-1), work);
      assert.ok(!args.includes("--depth"));
      return git(cwd, ...args.slice(0, -2), bare, work);
    }
    if (args[0] === "push") {
      const destination = args.at(-1);
      assert.equal(destination, `${local("rev-parse", "HEAD")}:${ref}`);
      assert.ok(!args.some((arg) => arg.startsWith("--force")));
      pushes.push(destination);
      changes.beforePush?.();
      const result = git(cwd, ...args);
      const request = requests.find((pull) => pull.state === "open");
      if (request) request.head.sha = remote("rev-parse", ref);
      return result;
    }
    return git(cwd, ...args);
  }

  const prepare = () =>
    preparePublisher(home, run, exists, {
      mode: "pull-request",
      autoMerge: changes.auto ? machine : undefined,
      onPublication: (state) => {
        events.push(state);
        changes.onPublication?.(state);
      },
      productionRevision: async () =>
        changes.deployed && { id: changes.deploymentId ?? "dpl_fixture", revision: changes.deployed },
      deploymentFetch: async (url) => {
        assert.equal(url.origin, "https://nupix.vercel.app");
        changes.checked = (changes.checked ?? 0) + 1;
        changes.duringAssetCheck?.();
        return new Response(null, {
          status: changes.assetsReady ? 200 : 404,
          headers: { "content-type": "application/json" },
        });
      },
    });
  return {
    prepare,
    home,
    work,
    legacy,
    git,
    local,
    remote,
    requests,
    events,
    pushes,
    changes,
    createAttempts: () => createAttempts,
  };
}

test("pull-request mode is explicit and preserves a legacy checkout with pending work", async (t) => {
  assert.equal(recorderAutoMergeSettings({}), undefined);
  assert.throws(
    () => recorderAutoMergeSettings({ KA_HVISS_RECORDER_AUTO_MERGE: "1" }),
    /requires pull-request mode/,
  );
  assert.deepEqual(
    recorderAutoMergeSettings({
      KA_HVISS_PUBLISH_MODE: "pull-request",
      KA_HVISS_RECORDER_AUTO_MERGE: "1",
      KA_HVISS_RECORDER_GITHUB_USER_ID: String(machine.actor),
      KA_HVISS_RECORDER_POLICY_APP_ID: String(machine.app),
      KA_HVISS_RECORDER_RULESET_ID: String(machine.ruleset),
      KA_HVISS_RECORDER_DESTINATION_RULESET_ID: String(machine.destinations),
    }),
    machine,
  );
  assert.equal(recorderPublishingMode(), "direct");
  assert.equal(recorderPublishingMode("direct"), "direct");
  assert.throws(() => recorderPublishingMode("pr"), /KA_HVISS_PUBLISH_MODE/);
  const pub = await fixture(t);
  const message = /direct publisher checkout/;
  const index = join(pub.legacy, report);
  await writeFile(index, '{"rounds":[],"matchStats":[]}\n');
  await assert.rejects(pub.prepare(), message);
  pub.git(pub.legacy, "add", "--", report);
  pub.git(pub.legacy, "commit", "--quiet", "-m", "Unpublished generated data");
  await assert.rejects(pub.prepare(), message);
  assert.equal(await readFile(index, "utf8"), '{"rounds":[],"matchStats":[]}\n');
  assert.equal(await exists(pub.work), false);
});

test("automatic merge requires current trusted reports and protection, then safely recovers a lost merge response", async (t) => {
  const pub = await fixture(t);
  pub.changes.auto = true;
  pub.changes.loose = true;
  const publisher = await pub.prepare();
  await publishedReviews(publisher);
  await stageReview(publisher, generatedId, {
    map: "de_nuke",
    motionVersion: 3,
    rounds: [{ number: 1, duels: [], motion: { players: [], frames: [[1, [2, 3]]] } }],
  });
  await publishStaged(publisher);
  const first = pub.local("rev-parse", "HEAD");
  assert.match(pub.events.at(-1).message, /strict/);
  pub.changes.loose = false;
  const blocked = [
    ["noDestinationGuard", true, /restriction on alternate merge destinations/],
    ["untrustedApp", true, /independent recorder policy check/],
    ["reportFinding", true, /report-only quality policy/],
    ["staleProof", true, /report-only quality policy/],
    ["reviewDecision", "CHANGES_REQUESTED", /blocking review/],
    ["ciConclusion", "cancelled", /failed or was cancelled/],
  ];
  for (const [key, value, reason] of blocked) {
    pub.changes[key] = value;
    await pub.prepare();
    assert.match(pub.events.at(-1).message, reason);
    assert.equal(pub.requests[0].draft, true);
    assert.equal(pub.changes.merges, undefined);
    pub.changes[key] = undefined;
  }
  pub.requests[0].user.id = 23;
  await pub.prepare();
  assert.match(pub.events.at(-1).message, /recorder-owned PR/);
  pub.requests[0].user.id = machine.actor;
  pub.changes.onPublication = (state) => {
    if (state.state !== "merging") return;
    const before = pub.remote("rev-parse", main);
    pub.changes.originalMain = before;
    const moved = pub.remote("commit-tree", `${main}^{tree}`, "-p", main, "-m", "Main moves before merge");
    pub.remote("update-ref", main, moved);
  };
  await pub.prepare();
  assert.match(pub.events.at(-1).message, /refs changed before the guarded merge/);
  assert.equal(pub.changes.merges, undefined);
  pub.remote("update-ref", main, pub.changes.originalMain);
  pub.changes.onPublication = (state) => {
    if (state.state === "merging") pub.requests[0].base.ref = "unrelated";
  };
  await pub.prepare();
  assert.match(pub.events.at(-1).message, /unexpected recorder pull request/);
  assert.equal(pub.changes.merges, undefined);
  pub.requests[0].base.ref = "main";
  pub.changes.onPublication = undefined;
  pub.changes.lostMergeResponse = true;
  await pub.prepare();
  assert.equal(pub.events.at(-1).state, "recovery-required");
  assert.equal(pub.changes.merges, 1);
  assert.equal(pub.changes.readied, 1);
  const next = await pub.prepare();
  assert.equal(pub.changes.merges, 1);
  assert.equal(pub.events.at(-1).state, "awaiting-deployment");
  assert.equal(pub.local("rev-parse", `refs/recorder/reconciled/1/${first}`), first);
  assert.ok((await publishedReviews(next)).published.has(generatedId));
  pub.changes.lostMergeResponse = false;
  await stageStats(next, generatedId, []);
  await publishStaged(next);
  assert.equal(pub.events.at(-1).state, "merge-accepted");
  assert.equal(pub.changes.merges, 2);
  assert.equal(pub.pushes.length, 2);
  pub.changes.deployed = pub.requests[1].merge_commit_sha;
  pub.changes.assetsReady = true;
  await pub.prepare();
  assert.deepEqual(
    pub.events.at(-1).deployments.map((batch) => batch.state),
    ["awaiting-deployment", "publication-verified"],
  );
});

test("auto mode blocks invalid generated content and mixed application commits", async (t) => {
  const pub = await fixture(t);
  pub.changes.auto = true;
  const publisher = await pub.prepare();
  await writeFile(join(pub.work, report), "export const notJson = true;\n");
  pub.local("add", "--", report);
  await publishStaged(publisher);
  assert.match(pub.events.at(-1).message, /Invalid or unreadable generated JSON/);
  for (const path of ["CODEOWNERS", "scripts/unrelated.mjs", ".github/workflows/extra.yml"]) {
    const output = join(pub.work, path);
    await mkdir(join(output, ".."), { recursive: true });
    await writeFile(output, "fixture");
    pub.local("add", "--", path);
  }
  await assert.rejects(publishStaged(publisher), /outside the generated assets/);
  assert.equal(pub.changes.readied, undefined);
  assert.equal(pub.changes.merges, undefined);
});

test("first branch push recovers a failed PR creation, then appends and starts fresh after a merge", async (t) => {
  const pub = await fixture(t);
  const publisher = await pub.prepare();
  assert.equal(pub.local("branch", "--show-current"), branch);
  assert.equal(pub.createAttempts(), 0);
  const base = pub.remote("rev-parse", main);
  pub.changes.failedCreations = 1;
  await stageStats(publisher, generatedId, [{ name: "First batch" }]);
  const progress = [];
  await assert.rejects(
    publishStaged(publisher, { count: 1 }, (phase, details) => progress.push({ phase, ...details })),
    /branch was pushed/,
  );
  const first = pub.remote("rev-parse", ref);
  assert.equal(pub.local("rev-parse", "HEAD"), first);
  assert.equal(pub.events.at(-1).state, "branch-pushed");
  assert.equal(pub.remote("rev-parse", main), base);
  assert.deepEqual(
    progress.map(({ phase, pending }) => [phase, pending]),
    [["uploading", undefined]],
  );

  pub.changes.createResponseLost = true;
  await pub.prepare();
  assert.equal(pub.pushes.length, 1);
  assert.deepEqual(
    pub.events.map((event) => event.state),
    ["committed", "branch-pushed", "branch-pushed", "ci-pending"],
  );
  assert.equal(pub.events.at(-1).head, first);
  assert.equal(pub.events.at(-1).number, 1);
  assert.match(pub.events.at(-1).message, /no run for the current revision/);
  await pub.prepare();
  assert.equal(pub.pushes.length, 1);
  assert.equal(pub.createAttempts(), 2);

  const advanced = pub.remote("commit-tree", `${main}^{tree}`, "-p", main, "-m", "Main advanced");
  pub.remote("update-ref", main, advanced);
  await stageStats(publisher, generatedId, [{ name: "Next batch" }]);
  assert.equal(await publishStaged(publisher), true);
  const second = pub.remote("rev-parse", ref);
  assert.equal(pub.local("rev-parse", "HEAD^"), first);
  assert.equal(pub.events.at(-1).number, 1);
  assert.equal(pub.events.at(-1).head, second);
  assert.equal(pub.remote("rev-parse", main), advanced);

  const merged = pub.remote("commit-tree", `${ref}^{tree}`, "-p", main, "-p", ref, "-m", "Merge recorder data");
  pub.remote("update-ref", main, merged);
  Object.assign(pub.requests[0], {
    state: "closed",
    merged: true,
    merged_at: "2026-12-17T12:00:00Z",
    merge_commit_sha: merged,
  });
  await pub.prepare();
  assert.equal(pub.local("rev-parse", "HEAD"), merged);
  await stageStats(publisher, generatedId, [{ name: "After merge" }]);
  assert.equal(await publishStaged(publisher), true);
  assert.equal(pub.events.at(-1).number, 2);
  assert.equal(pub.pushes.length, 3);
});

test("a concurrent remote commit rejects a push without losing the locally committed batch", async (t) => {
  const pub = await fixture(t);
  const publisher = await pub.prepare();
  await stageStats(publisher, generatedId, [{ name: "First batch" }]);
  await publishStaged(publisher);
  const start = pub.remote("rev-parse", ref);
  let competing;
  pub.changes.beforePush = () => {
    pub.git(pub.work, "push", "--quiet", "origin", `HEAD:refs/heads/fixture-transfer`);
    competing = pub.remote(
      "commit-tree",
      "refs/heads/fixture-transfer^{tree}",
      "-p",
      start,
      "-m",
      "Concurrent writer",
    );
    pub.remote("update-ref", ref, competing);
    pub.requests[0].head.sha = competing;
  };
  await stageStats(publisher, generatedId, [{ name: "Local pending" }]);
  await assert.rejects(publishStaged(publisher), /push failed.*preserved/i);
  const pending = pub.local("rev-parse", "HEAD");
  assert.notEqual(pending, competing);
  await assert.rejects(pub.prepare(), /remote recorder branch has unexpected commits/i);
  assert.equal(pub.remote("rev-parse", ref), competing);
  assert.equal(pub.local("rev-parse", "HEAD"), pending);
  assert.match(pub.local("show", `HEAD:${report}`), /Local pending/);
  assert.equal(pub.createAttempts(), 1);
});

test("closed PRs, bad squash payloads, and replacement PRs preserve the batch before safe reconciliation", async (t) => {
  const pub = await fixture(t);
  const publisher = await pub.prepare();
  await stageStats(publisher, generatedId, [{ name: "Preserved batch" }]);
  await publishStaged(publisher);
  const tip = pub.local("rev-parse", "HEAD");
  pub.requests[0].state = "closed";
  await assert.rejects(pub.prepare(), /closed without merging/);
  const previous = pub.remote("rev-parse", main);
  const wrong = pub.remote("commit-tree", `${main}^{tree}`, "-p", main, "-m", "Missing payload");
  pub.remote("update-ref", main, wrong);
  Object.assign(pub.requests[0], { merged: true, merged_at: "2026-12-17T12:00:00Z", merge_commit_sha: wrong });
  await assert.rejects(pub.prepare(), /missing expected generated content/);
  assert.equal(pub.local("rev-parse", "HEAD"), tip);
  const squash = pub.remote("commit-tree", `${ref}^{tree}`, "-p", previous, "-m", "Squash recorder data");
  pub.remote("update-ref", main, squash);
  pub.requests[0].merge_commit_sha = squash;
  pub.requests.push({ ...pub.requests[0], number: 2, state: "open", merged_at: null });
  await assert.rejects(pub.prepare(), /replacement recorder PR/);
  pub.requests.pop();
  const later = pub.remote("commit-tree", `${main}^{tree}`, "-p", main, "-m", "Main advances after squash");
  pub.remote("update-ref", main, later);
  assert.equal((await pub.prepare()).paused, true);
  assert.equal(pub.local("rev-parse", "HEAD"), later);
  assert.equal(pub.local("rev-parse", `refs/recorder/reconciled/1/${tip}`), tip);
  assert.equal(pub.events.at(-1).state, "recovery-required");
  pub.remote("update-ref", "-d", ref);
  const next = await pub.prepare();
  assert.equal(pub.pushes.length, 1);
  assert.equal(pub.createAttempts(), 1);
  await stageStats(next, generatedId, [{ name: "After squash" }]);
  assert.equal(await publishStaged(next), true);
  assert.equal(pub.events.at(-1).number, 2);
});

test("restarts keep merged batches separate and await the expected deployment and complete assets", async (t) => {
  const pub = await fixture(t);
  let publisher = await pub.prepare();
  const previous = pub.remote("rev-parse", main);
  await publishedReviews(publisher);
  await stageReview(publisher, generatedId, {
    motionVersion: 3,
    matchStats: [],
    rounds: [{ number: 1, duels: [], motion: { frames: [[1, [2, 3]]] } }],
  });
  await publishStaged(publisher);
  function squash(number) {
    const merge = pub.remote("commit-tree", `${ref}^{tree}`, "-p", main, "-m", `Squash #${number}`);
    pub.remote("update-ref", main, merge);
    pub.remote("update-ref", "-d", ref);
    Object.assign(pub.requests[number - 1], {
      state: "closed",
      merged: true,
      merged_at: "2026-12-17T12:00:00Z",
      merge_commit_sha: merge,
    });
    return merge;
  }
  const first = squash(1);
  pub.changes.deployed = previous;
  publisher = await pub.prepare();
  assert.equal(pub.events.at(-1).state, "awaiting-deployment");
  assert.equal(pub.changes.checked, undefined);
  assert.ok((await publishedReviews(publisher)).published.has(generatedId));
  const match = "4980dd05-9489-4b53-9f0d-a64dab51a904";
  await stageReview(publisher, match, {
    motionVersion: 3,
    rounds: [{ number: 1, duels: [], motion: { frames: [[1, [2, 3]]] } }],
  });
  await publishStaged(publisher);
  const second = squash(2);
  pub.changes.deployed = first;
  await pub.prepare();
  assert.deepEqual(
    pub.events.at(-1).deployments.map((b) => b.state),
    ["awaiting-deployment", "awaiting-deployment"],
  );
  assert.equal(pub.changes.checked, 1);
  pub.changes.assetsReady = true;
  pub.changes.deployed = second;
  pub.changes.duringAssetCheck = () => {
    pub.changes.deploymentId = `dpl_swap${pub.changes.checked}`;
  };
  await pub.prepare();
  assert.deepEqual(
    pub.events.at(-1).deployments.map((b) => b.state),
    ["awaiting-deployment", "awaiting-deployment"],
  );
  pub.changes.duringAssetCheck = undefined;
  pub.changes.deployed = second;
  await pub.prepare();
  assert.deepEqual(
    pub.events.at(-1).deployments.map((b) => b.deployed),
    [second, second],
  );
  assert.equal(pub.events.at(-1).state, "publication-verified");
  assert.equal(pub.pushes.length, 2);
});

test("a failed first push preserves the batch when advancing main creates a rebase conflict", async (t) => {
  const pub = await fixture(t);
  const publisher = await pub.prepare();
  await stageStats(publisher, generatedId, [{ name: "Interrupted batch" }]);
  pub.changes.beforePush = () => {
    throw new Error("Fixture network failure.");
  };
  await assert.rejects(publishStaged(publisher), /push failed.*preserved/i);
  const pending = pub.local("rev-parse", "HEAD");
  assert.equal(pub.local("ls-remote", "--refs", "origin", ref), "");
  assert.equal(pub.createAttempts(), 0);

  await writeFile(join(pub.legacy, report), '{"rounds":[],"matchStats":[{"name":"Concurrent main edit"}]}\n');
  pub.git(pub.legacy, "add", "--", report);
  pub.git(pub.legacy, "commit", "--quiet", "-m", "Independent main edit");
  pub.git(pub.legacy, "update-ref", "refs/remotes/origin/main", "HEAD");
  pub.git(pub.work, "fetch", "--quiet", pub.legacy, main);
  pub.git(pub.work, "push", "--quiet", "origin", `FETCH_HEAD:${main}`);
  pub.changes.beforePush = undefined;
  await assert.rejects(pub.prepare(), /rebase stopped.*preserved/i);
  assert.equal(pub.local("rev-parse", ref), pending);
  assert.equal(pub.local("ls-remote", "--refs", "origin", ref), "");
  assert.match(pub.local("ls-files", "--unmerged"), /src\/replay\/published\//);
  await assert.rejects(pub.prepare(), /in-progress Git operation/);
});

test("pull-request mode rejects unexpected destinations, unauthorized commits and missing CLI", async (t) => {
  const pub = await fixture(t);
  pub.changes.missingGh = true;
  await assert.rejects(pub.prepare(), /requires GitHub CLI/);
  pub.changes.missingGh = false;
  pub.requests.push({
    number: 17,
    state: "open",
    head: { ref: branch, sha: "a".repeat(40), repo: { full_name: "someone-else/ka-hviss-esports" } },
    base: { ref: "main", repo: { full_name: repository } },
  });
  await assert.rejects(pub.prepare(), /unexpected recorder pull request/);
  pub.requests.pop();
  const publisher = await pub.prepare();
  await writeFile(join(pub.work, "unrelated.txt"), "fixture");
  await assert.rejects(pub.prepare(), /checkout has unstaged files/);
  assert.equal(await readFile(join(pub.work, "unrelated.txt"), "utf8"), "fixture");
  await stageStats(publisher, generatedId, [{ name: "Generated" }]);
  pub.changes.pushUrl = "https://example.invalid/not-the-recorder.git";
  await assert.rejects(publishStaged(publisher), /Unexpected publisher checkout/);
  pub.changes.pushUrl = origin;
  pub.local("add", "--", "unrelated.txt");
  await assert.rejects(publishStaged(publisher), /outside the generated assets/);
  pub.local("commit", "--quiet", "-m", "Unauthorized commit");
  await assert.rejects(pub.prepare(), /outside the generated assets/);
  assert.deepEqual(pub.pushes, []);
});
