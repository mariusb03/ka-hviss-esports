import assert from "node:assert/strict";
import test from "node:test";
import { summarizePlayerMaps } from "../src/data/player-maps.ts";

function game(day, score, player, dataSource = "matchmaking") {
  return {
    map_name: "de_nuke",
    data_source: dataSource,
    finished_at: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`,
    team_scores: [
      { team_number: 3, score: 13 },
      { team_number: 2, score },
    ],
    stats: [{ steam64_id: "roster-player", initial_team_number: 2, ...player }],
  };
}

test("Premier map averages use totals for K/D and damage, with the player's own team score", () => {
  const win = game(4, 16, {
    total_kills: 12,
    total_deaths: 6,
    total_damage: 900,
    rounds_count: 10,
    leetify_rating: 0.03,
  });
  const draw = game(3, 13, {
    total_kills: 18,
    total_deaths: 24,
    total_damage: 1500,
    rounds_count: 20,
    leetify_rating: null,
  });
  const loss = game(2, 10, { total_kills: 10, total_deaths: 10, leetify_rating: 0.01 });
  const competitive = game(5, 20, { total_kills: 50, total_deaths: 4 }, "matchmaking_competitive");
  const incomplete = {
    ...game(6, 13, { total_kills: 1, total_deaths: 1 }),
    team_scores: [{ team_number: 2, score: 13 }],
  };
  assert.deepEqual(summarizePlayerMaps([competitive, draw, win, incomplete, loss], "roster-player"), {
    size: 3,
    rows: [{ name: "de_nuke", games: 3, wins: 1, draws: 1, losses: 1, kd: 1, adr: 80, leetify: 0.02 }],
  });
});

test("map performance is limited to the 30 newest scored Premier matches", () => {
  const games = Array.from({ length: 31 }, (_, index) => game(index + 1, 16, { total_kills: 1, total_deaths: 1 }));
  games[0].map_name = "de_train";
  const sample = summarizePlayerMaps(games, "roster-player");
  assert.equal(sample.size, 30);
  assert.deepEqual(
    sample.rows.map((row) => row.name),
    ["de_nuke"],
  );
});
