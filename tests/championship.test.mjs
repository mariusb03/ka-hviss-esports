import { test } from "node:test";
import assert from "node:assert/strict";
import { players } from "../src/data/players.ts";
import { championship, points } from "../src/features/arcade/championship.ts";
const start = Date.parse("2026-12-21T00:00:00Z");
const day = 86400000;
function game(offset, kills, score = [5, 13]) {
  return {
    id: "match-" + offset,
    finishedAt: new Date(start + offset * day).toISOString(),
    teamScore: score,
    stats: kills.map((total_kills, i) => ({
      steam64_id: players[i].steamId,
      total_kills,
      initial_team_number: 2,
    })),
  };
}
test("best three count and movement compares against standings before the newest result", () => {
  const games = [game(0, [4, 5]), game(1, [6, 7]), game(2, [3, 4]), game(3, [19, 0], [13, 10])];
  const {
    weeks: [board],
    hall,
  } = championship(games.reverse(), start + 4 * day);
  assert.deepEqual(
    board.rows.map((r) => [r.total, r.rank, r.prior]),
    [
      [34, 1, 2],
      [17, 2, 1],
    ],
  );
  assert.equal(hall.length, 0);
  assert.equal(points(board.rows[0].entries[0]), 24);
});
test("Monday UTC closes shared titles and empty weeks leave past champions intact", () => {
  const past = game(-1, [7, 7, 3]),
    live = game(0, [22, 0]);
  const results = championship([past, live, game(1, [60, 0])], start);
  assert.equal(results.current, "2026-12-21");
  assert.equal(results.weeks[0].matches, 1);
  assert.deepEqual(
    results.completed[0].rows.map((r) => r.rank),
    [1, 1, 3],
  );
  assert.equal(results.hall.length, 2);
  assert.equal(championship([past], start + 21 * day).completed[0].start, "2026-12-14");
});
test("no points from split, incomplete, unscored or duplicate-only rosters; zero is a real score", () => {
  const split = game(0, [1, 3]);
  split.stats[0].initial_team_number = 3;
  const solo = game(2, [11]);
  solo.stats.push(solo.stats[0]);
  const cases = [split, game(1, [4, null]), solo, { ...game(3, [0, 8]), teamScore: undefined }, game(4, [0, 0])];
  const {
    weeks: [board],
  } = championship(cases, start + 5 * day);
  assert.equal(board.matches, 1);
  assert.equal(board.rows[0].total, 0);
  assert.equal(board.leaders.length, 0);
});
test("challenge rotates, missing measures earn nothing and bonuses count once per game", () => {
  const games = [game(0, [12, 12]), game(-7, [7, 7])];
  Object.assign(games[0].stats[1], { total_hs_kills: 10, dpr: 99, trade_kills_succeed: 3, flash_assist: 2 });
  const {
    weeks: [a, b],
  } = championship(games, start);
  assert.notEqual(a.challenge.name, b.challenge.name);
  assert.deepEqual(
    a.rows.map((r) => r.total),
    [17, 12],
  );
});
