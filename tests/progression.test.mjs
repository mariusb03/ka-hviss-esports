import test from "node:test";
import assert from "node:assert/strict";
import { career, skill } from "../src/features/ranked/progression.ts";
const player = { steamId: "one" };
const row = (n, r, result = "W") => ({
  player,
  steps: Array.from({ length: n }, () => ({
    result,
    game: { stats: [{ steam64_id: "one", leetify_rating: r }] },
  })),
});
test("skill placements omit missing evidence and cap extremes symmetrically", () => {
  assert.deepEqual(skill([row(10, undefined)])[0], { games: 0, score: null, player });
  assert.equal(skill([row(4, 1)])[0].score, null);
  assert.deepEqual(
    skill([row(5, 1), row(5, -1, "L"), row(5, 0.1), row(500, 0, "D")]).map((r) => r.score),
    [75, 75, 50, 25],
  );
});
test("career counts positive gains across resets and peak prefers higher tier", () => {
  const data = career(
    [[30], [30, 60, 90, 80, 90, 0]].map((list, i) => ({
      month: String(2 - i),
      board: [{ player, rank: 1, steps: list.map((points) => ({ points, tier: points ? 0 : 1 })) }],
    })),
    player.steamId,
  );
  assert.deepEqual([data.earned, data.peak, data.rp], [130, 1, 0]);
  assert.deepEqual(
    data.history.map((h) => h.month),
    ["1", "2"],
  );
});
