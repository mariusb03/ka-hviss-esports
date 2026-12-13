import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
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
} from "../scripts/replay-publisher.mjs";

const id = "test-match";
const reportPath = join("src", "replay", "published", id + ".json");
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
  await publishedReviews(pub);
  await stageReview(pub, id, {
    motionVersion,
    rounds: [{ number: 1, motion: { frames }, duels: [{ attacker: { id: "first" }, victim: { id: "second" } }] }],
  });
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

test("publisher only requests the four allowed content directories and skips empty commits", async () => {
  const commands = [];
  const pub = {
    work: "fixture",
    git: (cmd, ...args) => {
      commands.push(cmd);
      if (cmd === "diff") {
        assert.deepEqual(
          args.slice(args.indexOf("--") + 1).map((x) => x.replaceAll("\\", "/")),
          ["src/replay/published", "public/replay-data", "src/replay/video", "public/highlight-videos"],
        );
        return "";
      }
    },
  };
  assert.equal(await publishStaged(pub, () => assert.fail()), false);
  assert.deepEqual(commands, ["diff"]);
});

test("Windows sync installer includes all runtime imports", async () => {
  const script = await readFile("scripts/install-steam-sync.ps1", "utf8");
  const files = new Set([...script.matchAll(/'((?:scripts|src|shared)\/[^']+)'/g)].map((match) => match[1]));
  const pending = new Set(["scripts/steam-sync.mjs", "scripts/manage-steam-teammates.mjs"]);
  for (const path of pending) {
    assert.ok(files.has(path), "Missing from Windows runtime: " + path);
    const code = await readFile(path, "utf8");
    for (const [, specifier] of code.matchAll(/import\s+(?!type\b)[^;]+?\sfrom\s+"(\.[^"]+)"/g)) {
      pending.add(posix.join(posix.dirname(path), specifier));
    }
  }
  assert.ok(pending.has("scripts/replay-publisher.mjs"));
  assert.ok(pending.has("src/replay/parse.ts"));
});
