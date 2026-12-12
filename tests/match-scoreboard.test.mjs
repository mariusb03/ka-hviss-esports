import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bestScoreboardValue, nextScoreboardSort, scoreboardStats, sortScoreboardPlayers,
} from "../src/data/match-scoreboard.ts";

const stat = id => scoreboardStats.find(column => column.id === id);

test("each column sorts numerically in both directions with stable ties and missing values last", () => {
  const rows = [
    { name: "Zulu", cs_rating_change: null },
    { name: "Baker", cs_rating_change: -120 },
    { name: "Abel", cs_rating_change: 8 },
    { name: "Charlie", cs_rating_change: 8 },
    { name: "Delta", cs_rating_change: 100 },
  ];
  const names = sort => sortScoreboardPlayers(rows, sort).map(player => player.name);
  const change = stat("change");
  const descending = nextScoreboardSort(undefined, change);
  assert.deepEqual(names(descending), ["Delta", "Abel", "Charlie", "Baker", "Zulu"]);
  assert.deepEqual(names(nextScoreboardSort(descending, change)), ["Baker", "Abel", "Charlie", "Delta", "Zulu"]);
  assert.deepEqual(names(nextScoreboardSort(descending, "player")), ["Abel", "Baker", "Charlie", "Delta", "Zulu"]);
  assert.deepEqual(names(undefined), ["Zulu", "Baker", "Abel", "Charlie", "Delta"]);
});

test("leaders are independent of sort order and lower values lead deaths and time to damage", () => {
  const rows = [
    { name: "Abel", total_deaths: 0, reaction_time: 0, total_kills: 12 },
    { name: "Baker", total_deaths: 5, reaction_time: 0.51, total_kills: 12 },
    { name: "Charlie", total_deaths: 3, reaction_time: 0.64, total_kills: 8 },
  ];
  const ttd = stat("time-to-damage");
  assert.deepEqual(sortScoreboardPlayers(rows, nextScoreboardSort(undefined, ttd)).map(player => player.name),
    ["Baker", "Charlie", "Abel"]);
  assert.equal(bestScoreboardValue(rows, ttd), 0.51);
  assert.equal(bestScoreboardValue(rows, stat("deaths")), 0);
  assert.equal(bestScoreboardValue(rows, stat("kills")), 12);
  assert.equal(bestScoreboardValue(rows, stat("adr")), undefined);
});

test("personal form displays the existing rating delta and demo losses rank lower first", () => {
  const form = stat("personal-form");
  assert.equal(form.format(form.read({ form_delta: 0.081395 })), "+8.1");
  assert.equal(form.format(form.read({ form_delta: null })), "—");
  assert.equal(stat("headshots").read({ total_kills: 0, total_hs_kills: 0 }), undefined);
  const players = [
    { name: "Pending" }, { name: "Player A", competition: { openingLosses: 2 } },
    { name: "Player B", competition: { openingLosses: 0 } },
  ];
  const losses = stat("opening-losses");
  assert.equal(bestScoreboardValue(players, losses), 0);
  assert.deepEqual(sortScoreboardPlayers(players, nextScoreboardSort(undefined, losses)).map(player => player.name),
    ["Player B", "Player A", "Pending"]);
});
