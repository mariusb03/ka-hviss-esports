import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { vercelProductionLookup } from "../scripts/publishing-vercel.mjs";
import { recorderPreflight } from "../scripts/recorder-preflight.mjs";

const config = {
  KA_HVISS_VERCEL_PROJECT_ID: "prj_fixture",
  KA_HVISS_VERCEL_TEAM_ID: "team_fixture",
  KA_HVISS_VERCEL_TOKEN: "fixture-token",
};
const revision = "a".repeat(40);
const aliased = { alias: "nupix.vercel.app", projectId: "prj_fixture", deploymentId: "dpl_fixture" };
const production = {
  id: "dpl_fixture",
  projectId: "prj_fixture",
  aliasAssigned: true,
  target: "production",
  readyState: "READY",
  readySubstate: "PROMOTED",
  gitSource: { type: "github", ref: "main", repoId: 1366718211, sha: revision },
};

test("Vercel lookup reads the production alias and its exact authenticated deployment", async () => {
  const requests = [];
  const resolve = vercelProductionLookup(config, async (url, options) => {
    requests.push(url.pathname + url.search);
    assert.equal(url.origin, "https://api.vercel.com");
    assert.equal(options.headers.Authorization, "Bearer fixture-token");
    assert.equal(options.method, "GET");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.ok(options.signal instanceof AbortSignal);
    return Response.json(requests.length === 1 ? aliased : production);
  });
  assert.deepEqual(await resolve(), { id: production.id, revision });
  assert.deepEqual(requests, [
    "/v4/aliases/nupix.vercel.app?projectId=prj_fixture&teamId=team_fixture",
    "/v13/deployments/dpl_fixture?withGitRepoInfo=true&teamId=team_fixture",
  ]);
  assert.equal(
    vercelProductionLookup({ VERCEL_TOKEN: "unused" }, () => assert.fail()),
    undefined,
  );
});

test("Vercel lookup withholds identity when routing, authentication, or deployment metadata is unverified", async () => {
  async function lookup(assignment, deployment) {
    const resolve = vercelProductionLookup(config, async (url) => {
      if (url.pathname.startsWith("/v4/")) return Response.json(assignment);
      return deployment instanceof Response ? deployment : Response.json(deployment);
    });
    assert.equal(await resolve(), undefined);
  }
  for (const invalid of [
    { ...aliased, projectId: "prj_other" },
    { ...aliased, redirect: "preview.invalid" },
    { ...aliased, deployment: { id: "dpl_different" } },
    { ...aliased, deploymentId: "../other" },
  ])
    await lookup(invalid, production);
  for (const invalid of [
    { ...production, target: null },
    { ...production, readySubstate: "STAGED" },
    { ...production, projectId: "prj_other" },
    { ...production, id: "dpl_other" },
    { ...production, deletedAt: 123 },
    { ...production, softDeletedByRetention: true },
    { ...production, gitSource: { ...production.gitSource, repoId: 123 } },
    { ...production, gitSource: { ...production.gitSource, repoId: [1366718211] } },
    { ...production, gitSource: { ...production.gitSource, sha: null } },
    { ...production, gitSource: { ...production.gitSource, ref: "recorder/publish" } },
    new Response(null, { status: 401 }),
    new Response("{bad"),
  ])
    await lookup(aliased, invalid);
  assert.equal(
    await vercelProductionLookup(config, async () => {
      throw new Error("network unavailable");
    })(),
    undefined,
  );
});

test("preflight uses read-only commands and retains interrupted and pending publisher data", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "nupix-preflight-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  await mkdir(join(home, "publisher", ".git"), { recursive: true });
  await mkdir(join(home, "publisher-pr", ".git", "rebase-merge"), { recursive: true });
  const files = [{ path: "src/data/stat-history/2026-11.json", blob: revision }];
  await writeFile(
    join(home, "publisher-publications.json"),
    JSON.stringify({
      version: 1,
      observed: { number: 2, head: revision },
      batches: [{ number: 1, head: revision, merge: revision, files }],
    }),
  );
  const commands = [];
  const input = {
    home,
    online: false,
    nodeVersion: "22.24.0",
    exists: (path) =>
      access(path).then(
        () => true,
        () => false,
      ),
    run: (command, args) => {
      commands.push([command, args[0]]);
      if (command === "gh") throw Object.assign(new Error("fixture"), { code: "ENOENT" });
      if (args[0] === "remote") return "https://github.com/mariusb03/ka-hviss-esports.git";
      if (args[0] === "branch") return "main";
      if (args[0] === "rev-list") return "2";
      return "";
    },
  };
  const report = await recorderPreflight(input);
  assert.equal(report.automaticMerge, "disabled");
  assert.deepEqual(report.publisher, { commitsAheadOfLocalMain: 2, workingChanges: false });
  assert.equal(report["publisher-pr"], "git-operation-in-progress");
  assert.equal(report.node24, "requires-node-24");
  assert.equal(report.gh, "missing");
  assert.equal(report.github, "unverified");
  assert.equal(report.deployment, "configuration-missing-or-invalid");
  assert.equal(report.pendingDeployments, 1);
  assert.equal(report.pendingPullRequest, 2);
  assert.deepEqual(
    commands.map(([, action]) => action),
    ["--version", "--version", "--version", "remote", "remote", "branch", "rev-list", "status"],
  );
  const away = await recorderPreflight({ ...input, home: undefined, productionLookup: () => assert.fail() });
  assert.equal(away.recorder, "recorder-home-unavailable");
  assert.equal(away.deployment, "configured-access-unverified");
  const live = await recorderPreflight({
    ...input,
    home: undefined,
    online: true,
    productionLookup: async () => ({ id: production.id, revision }),
    run(command, args) {
      if (command !== "gh" || args[0] === "--version") return "";
      if (args[0] === "auth") {
        assert.deepEqual(args, ["auth", "status", "--hostname", "github.com"]);
        return "";
      }
      assert.deepEqual(args.slice(0, 3), ["api", "--hostname", "github.com"]);
      return args[3].endsWith("quality.yml")
        ? "123"
        : '{"full_name":"mariusb03/ka-hviss-esports","permissions":{"push":true}}';
    },
  });
  assert.equal(live.github, "repo-reports-push-role-and-actions-read-verified");
  assert.equal(live.deployment, "production-identity-verified");
});
