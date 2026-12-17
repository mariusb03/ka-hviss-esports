import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  preparePublisher,
  publishStaged,
  recorderPublishingMode,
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
        head: { ref: branch, sha: remote("rev-parse", ref), repo: { full_name: repository } },
        base: { ref: "main", repo: { full_name: repository } },
      };
      requests.push(pull);
      if (changes.createResponseLost) throw new Error("Fixture creation response lost.");
      return JSON.stringify(pull);
    }
    assert.equal(command, "git");
    if (args[0] === "remote") return args.includes("--push") ? changes.pushUrl : origin;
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
    preparePublisher(home, run, exists, { mode: "pull-request", onPublication: (state) => events.push(state) });
  return {
    prepare,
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
    ["branch-pushed", "branch-pushed", "pull-request"],
  );
  assert.equal(pub.events.at(-1).head, first);
  assert.equal(pub.events.at(-1).number, 1);
  assert.match(pub.events.at(-1).message, /awaiting review and deployment/);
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
  Object.assign(pub.requests[0], { state: "closed", merged_at: "2026-12-17T12:00:00Z" });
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

test("closed and squash-merged pull requests pause reconciliation and retain the batch", async (t) => {
  const pub = await fixture(t);
  const publisher = await pub.prepare();
  await stageStats(publisher, generatedId, [{ name: "Preserved batch" }]);
  await publishStaged(publisher);
  const tip = pub.local("rev-parse", "HEAD");
  pub.requests[0].state = "closed";
  await assert.rejects(pub.prepare(), /closed without merging/);
  const squash = pub.remote("commit-tree", `${ref}^{tree}`, "-p", main, "-m", "Squash recorder data");
  pub.remote("update-ref", main, squash);
  pub.requests[0].merged_at = "2026-12-17T12:00:00Z";
  pub.requests.push({ ...pub.requests[0], number: 2, state: "open", merged_at: null });
  await assert.rejects(pub.prepare(), /needs reconciliation/);
  pub.requests.pop();
  pub.remote("update-ref", "-d", ref);
  await assert.rejects(pub.prepare(), /needs reconciliation/);
  assert.equal(pub.local("rev-parse", "HEAD"), tip);
  assert.equal(pub.pushes.length, 1);
  assert.equal(pub.createAttempts(), 1);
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
