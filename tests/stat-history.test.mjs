import assert from "node:assert/strict";
import { buildTeamMapRecord } from "../src/data/team-map-record.ts";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { archiveMatchStats, archivePath } from "../scripts/archive-match-stats.mjs";
import { mergeStatHistory } from "../src/data/match-stat-history.ts";
import { coverage } from "../src/data/hub.ts";
import { identifyMatch } from "../scripts/replay-publisher.mjs";

const first = "76561198285667407";
const second = "76561198815099525";
const guest = "76561198000000000";

function snapshot(id, month, stats, key = id) {
  return { id, key, finishedAt: `2026-${month}-10T18:00:00.000Z`, mode: "matchmaking", stats };
}

function row(steam64_id, headshots, flashes = 3) {
  return {
    steam64_id,
    name: steam64_id === first ? "First" : "Second",
    initial_team_number: 2,
    total_hs_kills: headshots,
    flashbang_thrown: flashes,
    unused_field: "ignore",
  };
}

test("a permanent archive keeps games after they drop out of the live feed", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nupix-history-test-"));
  const older = snapshot("older", "10", [row(first, 9), row(guest, 100)]);
  const newer = snapshot("newer", "11", [row(first, 11), row(second, 12)]);
  const response = (matches) => async () => Response.json(matches);
  try {
    assert.deepEqual(await archiveMatchStats(directory, response([older])), {
      matches: 1,
      changed: 1,
      files: [join(archivePath, "2026-10.json")],
    });
    const olderPath = join(directory, archivePath, "2026-10.json");
    const olderContents = await readFile(olderPath, "utf8");
    assert.deepEqual(await archiveMatchStats(directory, response([newer])), {
      matches: 2,
      changed: 1,
      files: [join(archivePath, "2026-11.json")],
    });
    const newerPath = join(directory, archivePath, "2026-11.json");
    const newerContents = await readFile(newerPath, "utf8");
    await writeFile(newerPath, newerContents.replaceAll("\n", "\r\n"));
    assert.deepEqual(await archiveMatchStats(directory, response([newer])), { matches: 2, changed: 0, files: [] });
    await mkdir(newerPath + ".tmp");
    const updated = { ...newer, stats: [row(first, 12)] };
    await assert.rejects(archiveMatchStats(directory, response([updated])), { code: "EISDIR" });
    assert.equal(await readFile(newerPath, "utf8"), newerContents.replaceAll("\n", "\r\n"));
    assert.equal(await readFile(olderPath, "utf8"), olderContents);
    const [saved] = JSON.parse(olderContents);
    assert.equal(saved.id, "older");
    assert.equal(saved.mode, "matchmaking");
    assert.equal(saved.stats.length, 1);
    assert.equal(saved.stats[0].total_hs_kills, 9);
    assert.equal(saved.stats[0].unused_field, undefined);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("a corrected or partially hidden match counts once and retains known values", () => {
  const archive = [snapshot("original", "10", [row(first, 8), row(second, 12)], "premier:shared")];
  const feed = [snapshot("reprocessed", "10", [row(first, 10, null)], "premier:shared")];
  const [match, ...others] = mergeStatHistory(archive, feed);
  assert.equal(others.length, 0);
  assert.equal(match.id, "reprocessed");
  assert.deepEqual(match.previousIds, ["original"]);
  assert.deepEqual(
    match.stats.map((player) => [player.total_hs_kills, player.flashbang_thrown]),
    [
      [10, 3],
      [12, 3],
    ],
  );
});
test("map records retain earlier known scores and skip games with incomplete map data", () => {
  const win = { ...snapshot("win", "10", [row(first, 10)]), map: "de_nuke", teamScore: [13, 9] };
  const draw = { ...snapshot("draw", "10", [row(first, 10)]), map: "de_nuke", teamScore: [15, 15] };
  const loss = { ...snapshot("loss", "11", [row(second, 11)]), map: "de_nuke", teamScore: [4, 13] };
  const unknown = { ...snapshot("unknown", "11", [row(second, 11)]), map: "de_nuke" };
  const merged = mergeStatHistory([win, draw, loss, unknown], [{ ...win, map: undefined, teamScore: undefined }]);
  assert.deepEqual(buildTeamMapRecord(merged), [
    { map: "de_nuke", played: 3, wins: 1, draws: 1, losses: 1, difference: -5 },
  ]);
});

test("archive corrections across months preserve public replay and highlight IDs and survive a failed refresh", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "nupix-alias-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const original = "3930dd05-9489-4b53-9f0d-a64dab51a904";
  const corrected = "766d9205-4e90-4942-8356-cdc37f532b35";
  const key = "matchmaking:shared";
  const old = {
    ...snapshot(original, "10", [row(first, 4), row(second, 5)], key),
    teamScore: [13, 0],
    map: "de_nuke",
  };
  const update = {
    ...snapshot(corrected, "11", [{ ...row(first, 5), total_kills: 0, leetify_rating: 0 }], key),
    teamScore: [13],
  };
  const other = { ...snapshot("another", "11", [row(first, 1)], "faceit:shared"), mode: "faceit" };
  const sync = (games) => archiveMatchStats(directory, async () => Response.json(games));
  await sync([old]);
  assert.deepEqual(await sync([update, other]), {
    matches: 2,
    changed: 2,
    files: ["2026-10.json", "2026-11.json"].map((name) => join(archivePath, name)),
  });
  const read = (month) => readFile(join(directory, archivePath, `2026-${month}.json`), "utf8");
  assert.deepEqual(JSON.parse(await read("10")), []);
  const saved = await read("11");
  const game = JSON.parse(saved).find((g) => g.key === key);
  assert.equal(game.id, corrected);
  assert.deepEqual(game.previousIds, [original]);
  assert.deepEqual(game.teamScore, [13, 0]);
  assert.equal(game.stats.length, 2);
  assert.equal(game.stats[0].total_kills, 0);
  assert.equal(game.stats[0].leetify_rating, 0);
  const lookup = coverage(
    game,
    (k) => k === original,
    (k) => (k === original ? 3 : 0),
    (k) => k === original,
  );
  assert.deepEqual([lookup.replay, lookup.video, lookup.count, lookup.scanned], [original, original, 3, true]);
  await assert.rejects(sync([{ ...update, finishedAt: "invalid" }]), /no complete snapshots/);
  await assert.rejects(
    archiveMatchStats(directory, async () => new Response(null, { status: 503 })),
    /HTTP 503/,
  );
  assert.equal(await read("11"), saved);
  await sync([update, other]);
  assert.deepEqual(JSON.parse(await read("11")), JSON.parse(saved));
});

test("recorder metadata preserves the public identifier and score order without inventing missing rounds", () => {
  const game = {
    id: "3930dd05-9489-4b53-9f0d-a64dab51a904",
    map_name: "de_ancient",
    finished_at: "2026-12-13T20:47:08.000Z",
  };
  assert.deepEqual(identifyMatch(game), {
    id: game.id,
    map: "de_ancient",
    finishedAt: game.finished_at,
    score: "—",
  });
  assert.equal(identifyMatch({ ...game, team_scores: [{ score: 13 }] }).score, "—");
  assert.equal(identifyMatch({ ...game, team_scores: [{ score: 0 }, { score: 13 }] }).score, "0–13");
});

test("a feed replacement can point back to an archived id across key changes", () => {
  const prior = snapshot("old", "09", [row(first, 3), row(second, 7)]);
  const latest = { ...snapshot("new", "10", [row(first, 0)]), previousIds: ["old"] };
  const merged = mergeStatHistory([prior], [latest]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].stats.find((p) => p.steam64_id === first).total_hs_kills, 0);
  assert.equal(merged[0].stats.find((p) => p.steam64_id === second).total_hs_kills, 7);
  assert.deepEqual(merged[0].previousIds, ["old"]);
});

test("a correction bridging multiple prior keys leaves one score and retains every alias", () => {
  const a = { ...snapshot("oldA", "10", [row(first, 8)]), teamScore: [13, 7], previousIds: ["legacy"] };
  const b = snapshot("oldB", "10", [row(second, 9)]);
  const correction = { ...snapshot("new", "10", [row(first, 0)]), previousIds: ["oldB", "legacy"] };
  const merged = mergeStatHistory([a, b], [correction]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].previousIds, ["legacy", "oldA", "oldB"]);
  assert.deepEqual(merged[0].teamScore, [13, 7]);
  assert.equal(merged[0].stats.length, 2);
  assert.equal(merged[0].stats.find((p) => p.steam64_id === first).total_hs_kills, 0);
  assert.deepEqual(mergeStatHistory(merged, [correction]), merged);
});
