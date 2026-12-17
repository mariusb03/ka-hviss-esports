import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { hasMediaSignature, publicationKind, qualityReportsPass } from "../scripts/ci/recorder-publication.mjs";
import { validateRecorderTree } from "../scripts/publishing-generated.mjs";
import { publishingRepository, publishingRepositoryId } from "../scripts/publishing-pull-request.mjs";

test("GitHub policy separates ordinary review from the authorized generated-only path", () => {
  const base = "a".repeat(40);
  const head = "b".repeat(40);
  const synthetic = "c".repeat(40);
  const repository = { id: publishingRepositoryId, full_name: publishingRepository };
  const event = {
    repository,
    pull_request: {
      number: 8,
      base: { sha: base, ref: "main", repo: repository },
      head: { sha: head, ref: "recorder/publish", repo: repository },
      user: { id: 32 },
    },
  };
  let paths = "src/data/stat-history/2026-11.json\0";
  const git = (command) => (command === "diff" ? paths : `${synthetic} ${base} ${head}`);
  const classify = () => publicationKind(git, event, synthetic, 32);
  assert.equal(classify(), "recorder");
  event.pull_request.user.id = 33;
  assert.throws(classify, /recorder identity/);
  event.pull_request.head.ref = "dev";
  assert.throws(classify, /publishing branch/);
  paths += ".github/workflows/quality.yml\0";
  assert.equal(classify(), "ordinary");
  event.pull_request.head.ref = "recorder/publish";
  event.pull_request.user.id = 32;
  assert.throws(classify, /ordinary development changes/);
  event.pull_request.base.ref = "other";
  assert.throws(classify, /verify the pull request/);
});

test("recorder quality policy rejects report-only findings and incomplete inventory", () => {
  const metric = { covered: 100, total: 100, percent: 100 };
  const scope = { lines: metric, branches: metric, functions: metric };
  const coverage = {
    warnings: [],
    counts: { passed: 16, tests: 16, failed: 0, cancelled: 0, skipped: 0, todo: 0 },
    inventory: { runtime: ["api/team.ts"], measured: ["api/team.ts"], missing: [] },
    source: { ...scope },
    backend: { ...scope },
  };
  const architecture = { modules: 10, violations: [], cycles: [], unsupported: [], unresolved: [] };
  assert.equal(qualityReportsPass(coverage, architecture), true);
  assert.equal(qualityReportsPass(coverage, { ...architecture, unsupported: ["computed import"] }), false);
  assert.equal(qualityReportsPass(coverage, { ...architecture, cycles: [["a", "b", "a"]] }), false);
  coverage.source.branches = { covered: 88, total: 100, percent: 88 };
  assert.equal(qualityReportsPass(coverage, architecture), false);
  coverage.source.branches = metric;
  coverage.inventory.measured = [];
  assert.equal(qualityReportsPass(coverage, architecture), false);
});

test("generated Git trees preserve archive and clip history and reject unauthorized paths, deletions and modes", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "nupix-generated-policy-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.invalid",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: home, encoding: "utf8" },
    );
  git("init", "--quiet", "--initial-branch=main");
  const match = "12345678-1234-1234-1234-123456789abc";
  const archive = "src/data/stat-history/2026-11.json";
  const manifest = `src/replay/video/${match}.json`;
  const historical = `public/highlight-videos/${match}/v2/round-1.mp4`;
  const video = `public/highlight-videos/${match}/v3/round-2-1200.mp4`;
  const image = video.replace(".mp4", ".jpg");
  const old = {
    id: match,
    key: "match-key",
    finishedAt: "2026-11-10T13:00:00.000Z",
    mode: "premier",
    map: "de_mirage",
    teamScore: [13, 11],
    stats: [{ steam64_id: "76561198285667407", name: "Fixture", initial_team_number: 2, total_kills: 3 }],
  };
  const clip = { round: 1, momentMs: 1000, name: "Fixture", kills: 2 };
  const newer = { round: 2, momentMs: 1200, name: "Fixture", kills: 3, poster: true };
  const mp4 = Buffer.from("000000106674797069736f6d00000000", "hex");
  const jpg = Buffer.from("ffd8ffe00010", "hex");
  async function put(path, value) {
    const destination = join(home, path);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, Buffer.isBuffer(value) ? value : JSON.stringify(value));
  }
  await put(archive, [old]);
  await put(manifest, { version: 2, clips: [clip] });
  await put(historical, mp4);
  git("add", ".");
  git("commit", "--quiet", "-m", "Published baseline");
  const base = git("rev-parse", "HEAD").trim();
  function candidate() {
    const head = git("commit-tree", git("write-tree").trim(), "-p", base, "-m", "Generated candidate").trim();
    const synthetic = git("commit-tree", `${head}^{tree}`, "-p", base, "-p", head, "-m", "PR test merge").trim();
    return () => validateRecorderTree(git, base, head, synthetic);
  }
  await put(manifest, { version: 3, clips: [newer], previousClips: [clip] });
  await put(video, mp4);
  await put(image, jpg);
  git("add", ".");
  assert.equal(candidate()().length, 3);
  assert.ok(hasMediaSignature(video, mp4));
  assert.ok(hasMediaSignature(image, jpg));
  assert.equal(hasMediaSignature(video, Buffer.from("fake movie")), false);
  assert.equal(hasMediaSignature(image, Buffer.from("fake poster")), false);
  await put(manifest, { version: 3, clips: [{ ...newer, kills: null }], previousClips: [clip] });
  git("add", "--", manifest);
  assert.throws(candidate(), /invalid generated clip identity/i);
  await put(manifest, { version: 3, clips: [newer], previousClips: [clip] });
  git("add", "--", manifest);
  git("update-index", "--force-remove", "--", image);
  assert.throws(candidate(), /references missing/);
  git("add", "--", image);
  await put(archive, []);
  git("add", "--", archive);
  assert.throws(candidate(), /lose historical match/);
  await put(archive, [{ ...old, map: undefined, teamScore: undefined }]);
  git("add", "--", archive);
  assert.throws(candidate(), /lose historical match/);
  await put(archive, [{ ...old, stats: [{ ...old.stats[0], total_kills: null }] }]);
  git("add", "--", archive);
  assert.throws(candidate(), /invalid generated archive player/i);
  await put(archive, [{ ...old, teamScore: [13, 12], stats: [{ ...old.stats[0], total_kills: 4 }] }]);
  git("add", "--", archive);
  assert.equal(candidate()().length, 4);
  await put(archive, [old]);
  const nextMonth = "src/data/stat-history/2026-12.json";
  await put(nextMonth, [
    { ...old, id: "duplicate-alias", key: "different-key", previousIds: [match], finishedAt: "2026-12-10" },
  ]);
  git("add", "--", archive, nextMonth);
  assert.throws(candidate(), /duplicate generated archive match identity/i);
  git("update-index", "--force-remove", "--", nextMonth);
  await put(manifest, { version: 3, clips: [newer] });
  git("add", "--", archive, manifest);
  assert.throws(candidate(), /lose historical clips/);
  await put(manifest, { version: 3, clips: [newer], previousClips: [clip] });
  git("add", "--", manifest);
  git("update-index", "--force-remove", "--", historical);
  assert.throws(candidate(), /outside the generated assets/);
  git("add", "--", historical);
  git("update-index", "--chmod=+x", "--", image);
  assert.throws(candidate(), /outside the generated assets/);
  git("update-index", "--chmod=-x", "--", image);
  await put("public/highlight-videos/unexpected.mjs", {});
  git("add", "--", "public/highlight-videos/unexpected.mjs");
  assert.throws(candidate(), /outside the generated assets/);
});
