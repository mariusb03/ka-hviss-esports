import assert from "node:assert/strict";
import { test } from "node:test";
import { teamStats } from "../src/features/match-details/categories.ts";

function winners(rows, tab, label, part = 0) {
  return teamStats(rows, tab).flatMap((row, index) =>
    row.find(([name]) => name === label)[1][part].best ? [index] : [],
  );
}

test("comparison stars rank the individual parts of a combined stat, including tied leaders", () => {
  const rows = [
    { total_kills: 15, total_deaths: 3, total_assists: 2, multi4k: 0 },
    { total_kills: 15, total_deaths: 8, total_assists: 7, multi4k: 1 },
    { total_kills: 9, total_deaths: 6, total_assists: 4, multi4k: 0 },
  ];
  assert.deepEqual(winners(rows, "Performance", "K / D / A"), [0, 1]);
  assert.deepEqual(winners(rows, "Performance", "K / D / A", 1), [0]);
  assert.deepEqual(winners(rows, "Performance", "K / D / A", 2), [1]);
  assert.deepEqual(winners(rows, "Performance", "3 / 4 / 5-kill rounds", 1), [1]);
});
test("stars use unrounded readings and skip missing, uniform or lone values", () => {
  const rows = [
    { accuracy: 0.3211, preaim: 0, reaction_time: 0 },
    { accuracy: 0.3212, preaim: 0, reaction_time: 0.35 },
    { accuracy: null, preaim: NaN },
  ];
  assert.deepEqual(winners(rows, "Aim", "Accuracy"), [1]);
  assert.deepEqual(winners(rows, "Aim", "Time to damage"), []);
  assert.deepEqual(winners(rows, "Aim", "Pre-aim error"), []);
  assert.deepEqual(winners(rows, "Aim", "Spray accuracy"), []);
});
test("lower wins for time, errors, wasted utility, opening losses and friendly fire", () => {
  const rows = [0, 1].map((i) => ({
    reaction_time: 0.3 + i,
    preaim: i,
    utility_on_death_avg: i,
    competition: { openingLosses: i },
    flashbang_hit_friend: i,
    trade_kills_succeed: i,
  }));
  for (const [tab, label] of [
    ["Aim", "Time to damage"],
    ["Aim", "Pre-aim error"],
    ["Utility", "Unused utility / death"],
    ["Opening duels & clutches", "Opening duels lost"],
    ["Teamplay & incidents", "Team flashed"],
  ]) {
    assert.deepEqual(winners(rows, tab, label), [0]);
  }
  assert.deepEqual(winners(rows, "Teamplay & incidents", "Trade kills"), [1]);
});
