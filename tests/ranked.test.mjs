import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../src/data/players.ts";
import { seasons, monthOf } from "../src/features/ranked/ladder.ts";
const now = Date.parse("2026-12-30T20:00Z");
const games = (results) =>
  [...results].map((letter, i) => ({
    key: String(i),
    id: String(i),
    mode: "matchmaking",
    finishedAt: new Date(now - 60000 + i * 1000).toISOString(),
    teamScore: letter === "W" ? [13, 7] : letter === "L" ? [7, 13] : [12, 12],
    stats: players.slice(0, 2).map((p) => ({ steam64_id: p.steamId, initial_team_number: 2 })),
  }));
const first = (results) => seasons(games(results).reverse(), now)[0].board[0];
test("promotion battles ignore draws, reset failed attempts and protect divisions", () => {
  const decider = first("WWWLDW");
  assert.equal(decider.playoff, true);
  assert.deepEqual(decider.series, ["L", "W"]);
  assert.equal(first("WWWLDWL").points, 60);
  const promoted = first("WWWLDWWL");
  assert.equal(promoted.tier, 1);
  assert.equal(promoted.points, 0);
  assert.equal(promoted.steps.at(-2).event, "Promoted to Copper");
  assert.equal(promoted.trophies[1].earned, true);
  assert.equal(first("WD").points, 40);
});
test("Solar is uncapped and tied crowns only appear after the Oslo month closes", () => {
  const history = games("W".repeat(25));
  const live = seasons(history, now)[0].board;
  assert.equal(live[0].tier, 4);
  assert.equal(live[0].points, 150);
  assert.equal(live[0].trophies[3].earned, false);
  const [empty, closed] = seasons(history, Date.parse("2026-12-31T23:00Z"));
  assert.equal(empty.month, "2027-01");
  assert.equal(empty.board[0].rank, 0);
  assert.deepEqual(
    closed.board.filter((r) => r.trophies[3].earned).map((r) => r.rank),
    [1, 1],
  );
  assert.equal(monthOf(Date.parse("2026-06-30T22:00Z")), "2026-07");
});
test("invalid, future, unknown-score, duplicate, split-team and other-mode matches earn nothing", () => {
  const [g] = games("W");
  for (const fields of [
    { teamScore: undefined },
    { teamScore: [0, 0] },
    { teamScore: [-1, 0] },
    { finishedAt: "bad" },
    { finishedAt: new Date(now + 1).toISOString() },
    { mode: "matchmaking_wingman" },
    { stats: [g.stats[0], g.stats[0]] },
    { stats: [g.stats[0], { ...g.stats[1], initial_team_number: 3 }] },
  ]) {
    assert.equal(seasons([{ ...g, ...fields }], now)[0].board[0].rank, 0);
  }
});
