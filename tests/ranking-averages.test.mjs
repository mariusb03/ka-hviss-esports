import test from "node:test";
import assert from "node:assert/strict";
import { buildExtraLeaders } from "../src/data/extra-match-stats.ts";
test("enemies per flash averages recorded games equally and ignores missing values and zero attempts", () => {
  const games = [
    [3, 2],
    [0, 6],
    [2, 0],
    [undefined, 3],
    [5, undefined],
  ].map(([flashbang_hit_foe, flashbang_thrown], id) => ({
    id: String(id),
    stats: [{ steam64_id: "a", flashbang_hit_foe, flashbang_thrown }],
  }));
  const leaders = (perMatch, min) =>
    buildExtraLeaders(games, new Map(), new Map([["a", "Player"]]), perMatch, min).rankings.get("flash-reach");
  for (const perMatch of [true, false]) {
    assert.equal(leaders(perMatch, 2)[0].value, 0.75);
    assert.equal(leaders(perMatch, 2)[0].matches, 2);
    assert.deepEqual(leaders(perMatch, 3), []);
  }
});
