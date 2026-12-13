import assert from "node:assert/strict";
import test from "node:test";
import { pairPlayerMaps } from "../src/data/player-maps.ts";
import { summarizePremierForm } from "../server/domain/rating/premierRating.ts";

function match(day, rank, leetify, type = 11) {
  return {
    id: String(day),
    finished_at: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z`,
    rank,
    rank_type: type,
    leetify_rating: leetify,
    outcome: "win",
    map_name: "de_nuke",
  };
}

test("recent Premier comparison excludes unrelated modes and uses the rating before the five-game window", () => {
  const data = summarizePremierForm({
    recent_matches: [
      match(7, 30_000, 0.8, 12),
      match(6, 10_100, 0.05),
      match(1, 10_000, 0.7),
      match(5, 10_200, null),
      match(2, 9_920, 0.03),
      match(3, 9_950, 0.01),
      match(4, 10_030, 0.03),
    ],
  });
  assert.deepEqual(
    data.history.map((point) => point.id),
    ["1", "2", "3", "4", "5", "6"],
  );
  assert.deepEqual(
    data.recent.map((point) => point.change),
    [-100, 170, 80, 30, -80],
  );
  assert.equal(data.ratingChange, 100);
  assert.equal(data.recentRating, 0.03);
  assert.equal(summarizePremierForm({ recent_matches: [match(1, 10_000, null)] }).ratingChange, null);
});

test("map comparison aligns players on the map and preserves maps played by only one player", () => {
  const first = [
    { name: "de_nuke", games: 4 },
    { name: "de_inferno", games: 2 },
  ];
  const second = [
    { name: "de_mirage", games: 8 },
    { name: "de_inferno", games: 1 },
  ];
  const paired = pairPlayerMaps(first, second);
  assert.deepEqual(
    paired.map((row) => [row.name, row.left?.games, row.right?.games]),
    [
      ["de_mirage", undefined, 8],
      ["de_nuke", 4, undefined],
      ["de_inferno", 2, 1],
    ],
  );
});
