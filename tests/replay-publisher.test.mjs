import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import test from "node:test";
import { motionVersion } from "../src/replay/review.ts";
import { videoVersion, highlightVideoPath } from "../src/replay/video-format.ts";
import {
  publishedReviews,
  stageReview,
  stageStats,
  stageClips,
  publishStaged,
  preparePublisher,
} from "../scripts/replay-publisher.mjs";

const id = "test-match";
const reportPath = join("src", "replay", "published", id + ".json");
const generatedId = "3930dd05-9489-4b53-9f0d-a64dab51a904";
const generated = `src/replay/published/${generatedId}.json`;
const origin = "https://github.com/mariusb03/ka-hviss-esports.git";
const exists = (file) =>
  access(file).then(
    () => true,
    () => false,
  );
async function fixture(t) {
  const work = await mkdtemp(join(tmpdir(), "nupix-publish-test-"));
  t.after(() => rm(work, { recursive: true, force: true }));
  const staged = [];
  return {
    work,
    staged,
    git: (command, ...args) => {
      if (command === "ls-tree") return staged.includes(reportPath) ? reportPath : "";
      assert.equal(command, "add");
      staged.push(...args.slice(1));
    },
  };
}

test("stage review separates motion, removes Steam IDs and accepts later stats without overwriting rounds", async (t) => {
  const pub = await fixture(t);
  const frames = [[0, [0, 1, 2, 3]]];
  const review = {
    motionVersion,
    rounds: [{ number: 1, motion: { frames }, duels: [{ attacker: { id: "first" }, victim: { id: "second" } }] }],
  };
  const original = structuredClone(review);
  await publishedReviews(pub);
  await stageReview(pub, id, review);
  assert.deepEqual(review, original);
  await stageReview(pub, id, review);
  const status = await publishedReviews(pub);
  assert.ok(status.published.has(id));
  assert.ok(!status.statsPublished.has(id));
  await stageStats(pub, id, [{ name: "Demo player" }]);
  const stored = JSON.parse(await readFile(join(pub.work, reportPath), "utf8"));
  assert.equal(stored.rounds[0].motion, undefined);
  assert.ok(stored.rounds[0].hasMotion);
  assert.deepEqual(stored.rounds[0].duels, [{ attacker: { id: "1" }, victim: { id: "2" } }]);
  assert.ok((await publishedReviews(pub)).statsPublished.has(id));
  const file = join(pub.work, "public", "replay-data", id, "v" + motionVersion, "1.json");
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")).frames, frames);
});

async function gitFixture(t) {
  const home = await mkdtemp(join(tmpdir(), "nupix-publisher-git-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const work = join(home, "publisher");
  const rawGit = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  rawGit(home, "init", "--quiet", "--initial-branch=main", work);
  const local = (...args) => rawGit(work, ...args);
  local("config", "user.name", "Recorder fixture");
  local("config", "user.email", "recorder@example.invalid");
  local("config", "commit.gpgsign", "false");
  local("config", "core.autocrlf", "false");
  local("commit", "--quiet", "--allow-empty", "-m", "Baseline");
  local("update-ref", "refs/remotes/origin/main", "HEAD");
  const pushes = [];
  const settings = { failPush: false, pushUrl: origin };
  const run = (command, args, options) => {
    assert.equal(command, "git");
    assert.equal(options.cwd, work);
    if (args[0] === "remote") return (args.includes("--push") ? settings.pushUrl : origin) + "\n";
    if (args[0] === "fetch") return local("fetch", "--quiet", ".", "refs/remotes/origin/main");
    if (args[0] === "push") {
      const tip = local("rev-parse", "HEAD").trim();
      assert.equal(args.at(-1), `${tip}:refs/heads/main`);
      pushes.push(tip);
      if (settings.failPush) throw new Error("Fixture push failed.");
      return local("update-ref", "refs/remotes/origin/main", "HEAD");
    }
    return execFileSync(command, args, { ...options, encoding: "utf8" });
  };
  return { home, work, local, run, pushes, settings, git: (...args) => run("git", args, { cwd: work }) };
}

test("retry rejects each unauthorized outgoing commit even when its net change was reverted", async (t) => {
  const fetcher = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const pub = await gitFixture(t);
  await writeFile(join(pub.work, "notes.txt"), "fixture");
  pub.local("add", "--", "notes.txt");
  pub.local("commit", "--quiet", "-m", "Unrelated change");
  pub.local("revert", "--no-edit", "HEAD");
  const tip = pub.local("rev-parse", "HEAD");
  await assert.rejects(preparePublisher(pub.home, pub.run, exists), /outside the generated assets/);
  assert.deepEqual(pub.pushes, []);
  assert.equal(pub.local("rev-parse", "HEAD"), tip);
  assert.equal(fetcher.mock.callCount(), 0);
});

test("publication commits the staged bytes and preserves worktree-only edits", async (t) => {
  const pub = await gitFixture(t);
  await publishedReviews(pub);
  await stageReview(pub, generatedId, {
    motionVersion,
    rounds: [{ number: 1, motion: { frames: [[0, [0, 1, 2, 3]]] }, duels: [] }],
  });
  const staged = pub.local("show", `:${generated}`);
  await writeFile(join(pub.work, generated), "worktree-only edit");
  await writeFile(join(pub.work, "notes.txt"), "unrelated");
  pub.local("add", "--", "notes.txt");
  await assert.rejects(publishStaged(pub), /outside the generated assets/);
  assert.equal(pub.local("show", ":notes.txt"), "unrelated");
  assert.equal(pub.pushes.length, 0);
  pub.local("restore", "--staged", "--", "notes.txt");
  assert.equal(await publishStaged(pub), true);
  assert.equal(pub.local("show", `HEAD:${generated}`), staged);
  assert.equal(await readFile(join(pub.work, generated), "utf8"), "worktree-only edit");
  assert.equal(pub.pushes.length, 1);
});

test("the recorder retries generated commits, skips duplicates, and resumes an interrupted index", async (t) => {
  const pub = await gitFixture(t);
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  t.mock.method(console, "warn", () => {});
  await publishedReviews(pub);
  await stageReview(pub, generatedId, {
    motionVersion,
    rounds: [{ number: 1, motion: { frames: [[0, [0, 1, 2, 3]]] }, duels: [] }],
  });
  const staged = pub.local("show", `:${generated}`);
  pub.settings.pushUrl = "https://example.invalid/unexpected.git";
  await assert.rejects(publishStaged(pub), /Unexpected publisher checkout/);
  assert.deepEqual(pub.pushes, []);
  pub.settings.pushUrl = origin;
  pub.settings.failPush = true;
  await assert.rejects(publishStaged(pub), /Fixture push failed/);
  const remote = "refs/remotes/origin/main";
  const advanced = pub.local("commit-tree", `${remote}^{tree}`, "-p", remote, "-m", "Advanced main").trim();
  pub.local("update-ref", remote, advanced);
  pub.settings.failPush = false;
  await preparePublisher(pub.home, pub.run, exists);
  assert.equal(pub.local("rev-parse", "HEAD^").trim(), advanced);
  assert.equal(pub.local("show", `HEAD:${generated}`), staged);
  assert.equal(pub.pushes.length, 2);
  assert.notEqual(pub.pushes[0], pub.pushes[1]);
  await preparePublisher(pub.home, pub.run, exists);
  assert.equal(pub.pushes.length, 2);
  await stageStats(pub, generatedId, [{ name: "Demo player" }]);
  const interrupted = pub.local("show", `:${generated}`);
  await preparePublisher(pub.home, pub.run, exists);
  assert.equal(pub.local("show", `HEAD:${generated}`), interrupted);
  assert.equal(pub.pushes.length, 3);
});

test("new highlight batches preserve older links and separate reverse clips", async (t) => {
  const pub = await fixture(t);
  const game = { id, map_name: "de_nuke", team_scores: [{ score: 13 }, { score: 11 }] };
  const source = join(pub.work, "fixture");
  await writeFile(source, "sample");
  const clips = ["ace", "whiff"].map((kind, i) => ({
    clip: { round: i + 1, kind, momentMs: 1000 },
    poster: source,
    output: source,
  }));
  const previousClips = [{ round: 3 }];
  const result = await stageClips(pub, game, clips, {
    selections: { positive: true, reverse: true },
    previousClips,
  });
  const stored = JSON.parse(await readFile(join(pub.work, "src", "replay", "video", id + ".json"), "utf8"));
  assert.equal(stored.version, videoVersion);
  assert.deepEqual(stored.previousClips, previousClips);
  assert.equal(stored.clips[0].kind, "ace");
  assert.equal(stored.reverseClips[0].kind, "whiff");
  assert.equal(result.length, 2);
  assert.equal(await readFile(join(pub.work, "public", highlightVideoPath(id, result[0])), "utf8"), "sample");
});

test("publisher skips an empty index", async () => {
  const commands = [];
  const pub = {
    work: "fixture",
    git: (cmd, ...args) => {
      commands.push(cmd);
      assert.deepEqual(args, ["--cached", "--raw", "--no-renames", "--ignore-submodules=none", "-z"]);
      return "";
    },
  };
  assert.equal(await publishStaged(pub), false);
  assert.deepEqual(commands, ["diff"]);
});

test("Windows sync installer includes all runtime imports", async () => {
  const script = await readFile("scripts/install-steam-sync.ps1", "utf8");
  const files = new Set([...script.matchAll(/'((?:scripts|src|shared)\/[^']+)'/g)].map((match) => match[1]));
  const pending = new Set([
    "scripts/steam-sync.mjs",
    "scripts/manage-steam-teammates.mjs",
    "scripts/recorder-preflight.mjs",
  ]);
  for (const path of pending) {
    assert.ok(files.has(path), "Missing from Windows runtime: " + path);
    const code = await readFile(path, "utf8");
    for (const [, specifier] of code.matchAll(/import\s+(?!type\b)[^;]+?\sfrom\s+"(\.[^"]+)"/g)) {
      pending.add(posix.join(posix.dirname(path), specifier));
    }
  }
  assert.ok(pending.has("scripts/replay-publisher.mjs"));
  assert.ok(pending.has("scripts/publishing-pull-request.mjs"));
  assert.ok(pending.has("scripts/publishing-quality.mjs"));
  assert.ok(pending.has("scripts/publishing-recovery.mjs"));
  assert.ok(pending.has("scripts/publishing-auto-merge.mjs"));
  assert.ok(pending.has("scripts/publishing-generated.mjs"));
  assert.ok(pending.has("scripts/coverage-policy.mjs"));
  assert.ok(pending.has("scripts/publishing-vercel.mjs"));
  assert.ok(pending.has("src/replay/parse.ts"));
});
