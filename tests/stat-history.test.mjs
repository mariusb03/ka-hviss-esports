import assert from "node:assert/strict";
import { buildTeamMapRecord } from "../src/data/team-map-record.ts";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { archiveMatchStats, archivePath } from "../scripts/archive-match-stats.mjs";
import { mergeStatHistory } from "../src/data/match-stat-history.ts";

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
    assert.deepEqual(await archiveMatchStats(directory, response([older])), { matches: 1, changed: 1 });
    assert.deepEqual(await archiveMatchStats(directory, response([newer])), { matches: 2, changed: 1 });
    const newerPath = join(directory, archivePath, "2026-11.json");
    const newerContents = await readFile(newerPath, "utf8");
    await writeFile(newerPath, newerContents.replaceAll("\n", "\r\n"));
    assert.deepEqual(await archiveMatchStats(directory, response([newer])), { matches: 2, changed: 0 });
    const [saved] = JSON.parse(await readFile(join(directory, archivePath, "2026-10.json"), "utf8"));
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
