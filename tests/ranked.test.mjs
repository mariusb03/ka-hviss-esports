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

import { movement, recapChanges } from "../src/features/ranked/movement.ts";
test("a shared game applies simultaneously and the debrief stays at its historical match", () => {
  const list = games("WWWWW");
  list[0].previousIds = ["alias"];
  const s = seasons(list.reverse(), now)[0];
  const id = players[0].steamId;
  const first = movement(s, id, "alias");
  assert.equal(first.rank, 1);
  assert.equal(first.after.points, 30);
  assert.equal(first.before, undefined);
  assert.deepEqual(movement(s, id, "1").passed, []);
  const last = movement(s, id, "4");
  assert.equal(last.before.tier, 0);
  assert.equal(last.after.tier, 1);
  assert.equal(last.after.points, 0);
  assert.equal(recapChanges(list, "4", now).get(id), "Promoted to Copper");
  assert.equal(movement(s, id), undefined);
});
test("overtakes can happen while absent and disappear when the spot is reclaimed", () => {
  const list = games("WDWW");
  for (const [i, g] of list.entries()) g.stats = [g.stats[i === 1 || i === 2 ? 1 : 0]];
  const s = seasons(list.slice(0, 3), now)[0];
  const [a, b] = players;
  const notification = movement(s, a.steamId);
  assert.equal(notification.prior, 1);
  assert.equal(notification.rank, 2);
  assert.deepEqual(notification.lost, [b]);
  assert.equal(movement(s, a.steamId, "2"), undefined);
  assert.deepEqual(movement(s, b.steamId, "2").passed, [a]);
  assert.equal(movement(seasons(list, now)[0], a.steamId), undefined);
});
test("tying a rival and entering the standings do not produce an overtake", () => {
  const list = games("WW");
  list.forEach((g, i) => {
    g.stats = [g.stats[i]];
  });
  const s = seasons(list, now)[0];
  assert.equal(movement(s, players[0].steamId), undefined);
  assert.equal(movement(s, players[1].steamId, "1").rank, 1);
});
test("reclaiming one rival's position keeps an earlier outstanding alert", () => {
  const list = games("WDWDWL");
  const participants = [0, 1, 1, 2, 2, 2];
  list.forEach((g, i) => {
    g.stats = [{ ...g.stats[0], steam64_id: players[participants[i]].steamId }];
  });
  assert.deepEqual(movement(seasons(list, now)[0], players[0].steamId).lost, [players[1]]);
});

test("a promotion unlock caps the RP gain and later matches cannot leak into the series", () => {
  const list = games("DWWWWW");
  const season = seasons(list, now)[0];
  const id = players[0].steamId;
  const unlock = movement(season, id, "3");
  assert.equal(unlock.before.points, 70);
  assert.equal(unlock.after.points, 90);
  assert.deepEqual(unlock.after.series, []);
  assert.deepEqual(movement(season, id, "4").after.series, ["W"]);
  assert.equal(movement(season, id, "5").after.tier, 1);
});
