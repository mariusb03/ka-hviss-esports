import assert from "node:assert/strict";
import test from "node:test";
import { matchesAsTeammates, premierChanges } from "../src/data/shared-matches.ts";

function game(
  id,
  player,
  team,
  day = 10,
  scores = [
    { team_number: 2, score: 11 },
    { team_number: 3, score: 13 },
  ],
) {
  return {
    id,
    map_name: "de_mirage",
    data_source: "matchmaking",
    finished_at: `2026-12-${day}T20:00:00Z`,
    team_scores: scores,
    stats: [
      {
        steam64_id: player,
        initial_team_number: team,
        total_kills: player === "a" ? 23 : 18,
        total_deaths: 11,
        total_assists: 6,
        dpr: 90.5,
        leetify_rating: 0.05,
      },
    ],
  };
}

test("shared matches join each player's own stats by match ID and include only teammates", () => {
  const first = game("first", "a", 3);
  const left = [first, game("solo", "a", 3), game("against", "a", 2), game("newest", "a", 2, 11, []), first];
  const right = [
    game("newest", "b", 2, 11),
    game("against", "b", 3),
    game("first", "b", 3),
    game("other", "b", 3),
  ];
  const rows = matchesAsTeammates(left, right, "a", "b");
  assert.deepEqual(
    rows.map((row) => row.id),
    ["newest", "first"],
  );
  assert.deepEqual(rows[0].score, { own: 11, opponent: 13 });
  assert.deepEqual(rows[1].score, { own: 13, opponent: 11 });
  assert.equal(rows[1].left.total_kills, 23);
  assert.equal(rows[1].right.total_kills, 18);
});

test("Premier movement is relative to the preceding rated game, including solo games", () => {
  const changes = premierChanges([
    { id: "one", rating: 10_000 },
    { id: "solo", rating: 10_300 },
    { id: "shared", rating: 9_900 },
  ]);
  assert.equal(changes.get("one"), null);
  assert.equal(changes.get("shared"), -400);
});
