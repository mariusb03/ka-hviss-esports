import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../shared/players.ts";
import { mapRun } from "../src/data/map-run.ts";
const id = players[0].steamId;
const game = (n) => ({
  id: String(n),
  key: String(n),
  map: "de_cache",
  mode: "matchmaking",
  finishedAt: new Date(n * 1000).toISOString(),
  teamScore: [13, 10],
  stats: [{ steam64_id: id, initial_team_number: 2 }],
});
test("personal map evidence excludes aliases, missing scores, other modes and future games", () => {
  const latest = game(9);
  const loss = { ...game(3), teamScore: [4, 13] };
  const run = mapRun(
    [
      game(10),
      latest,
      { ...game(8), previousIds: ["9"] },
      { ...game(7), map: "de_nuke" },
      { ...game(6), mode: "other" },
      { ...game(5), stats: [] },
      { ...game(4), teamScore: null },
      loss,
      loss,
      game(2),
    ],
    latest,
    id,
  );
  assert.deepEqual(run, { label: "Back to winning", values: ["W", "L", "W"], previous: loss });
});
test("avoid split squads and thin data and limit to six recorded games", () => {
  const games = Array.from({ length: 8 }, (_, i) => game(i));
  assert.equal(mapRun(games, game(0), id), undefined);
  assert.equal(mapRun(games, game(9), id).values.length, 6);
  const split = game(9);
  split.stats.push({ steam64_id: players[1].steamId, initial_team_number: 3 });
  assert.equal(mapRun(games, split, id), undefined);
});
