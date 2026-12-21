import test from "node:test";
import assert from "node:assert/strict";
import { readMatchIds, latestRecord, personalDigest, unreadMatches } from "../src/data/home-digest.ts";
import { players } from "../src/data/players.ts";
const id = players[0].steamId;
const games = [0.02, 0.05, undefined, 0, -0.01, 0.09].map((leetify_rating, i) => ({
  id: String(i),
  stats: [{ steam64_id: id, leetify_rating }],
  teamScore: i === 1 ? undefined : [13, 9],
}));
test("personal pulse uses five appearances, including zero ratings and omitting missing samples", () => {
  const result = personalDigest([{ stats: [] }, ...games], id);
  assert.deepEqual([result.games, result.scored, result.wins, result.count], [5, 4, 4, 4]);
  assert.ok(Math.abs(result.rating - 1.5) < 0.001);
  assert.equal(personalDigest([], id).rating, undefined);
});
test("a prior ID stays read, backfills count, and records survive a later lower performance", () => {
  const fresh = unreadMatches([{ id: "new", previousIds: ["old"] }, ...games], "old|2|3|4|5", "");
  assert.deepEqual(
    fresh.map((g) => g.id),
    ["0", "1"],
  );
  const ratings = [2, 5, 0, 4].map((v, i) => ({ v, g: games[i] }));
  assert.equal(latestRecord(ratings, new Set(["0", "1"])).g.id, "1");
  assert.equal(latestRecord(ratings, new Set(["0"])), undefined);
});

test("a read live match stays read on an older offline archive", () => {
  const seen = readMatchIds([{ id: "new", previousIds: ["old"] }]);
  assert.deepEqual(unreadMatches([{ id: "old" }], seen, ""), []);
  assert.deepEqual(unreadMatches([{ id: "first" }], readMatchIds([]), ""), [{ id: "first" }]);
});
