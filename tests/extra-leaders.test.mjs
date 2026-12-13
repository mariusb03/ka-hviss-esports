import assert from "node:assert/strict";
import test from "node:test";
import { buildExtraLeaders, formatExtraStat } from "../src/data/extra-match-stats.ts";

test("leaderboards total counts, average rates, preserve ties, and use declared sources", () => {
  const roster = new Map([
    ["a", "Alice"],
    ["b", "Bea"],
    ["c", "Chris"],
  ]);
  const row = (steam64_id, name, trade_kills_succeed, reaction_time, spray_accuracy, initial_team_number = 2) => ({
    steam64_id,
    name,
    initial_team_number,
    trade_kills_succeed,
    reaction_time,
    spray_accuracy,
    flashbang_hit_friend: 99,
  });
  const demo = (name, initialSide, teamKills, teamFlashes) => ({ name, initialSide, teamKills, teamFlashes });
  const first = {
    id: "first",
    stats: [
      row("a", "a player", 3, 0.35, 0.3),
      row("b", "B Player", 2, 0.4, 0.2),
      row("outside", "Guest", 100, 0.1, 1),
    ],
  };
  const second = {
    id: "second",
    stats: [
      row("a", "A Player", 2, 0.55, 0.5),
      row("a", "A Player", 999, 0.01, 0.99),
      row("b", "B Player", 3, null, undefined),
      row("c", "C Player", 1, 0, 0.1),
    ],
  };
  const replays = new Map([
    ["first", [demo("A Player", "T", 1, 4), demo("B Player", "CT", 10, 10), demo("B Player", "T", 0, 2)]],
  ]);
  const result = buildExtraLeaders([first, second, first], replays, roster);
  const ranking = (key) =>
    result.rankings.get(key).map(({ id, value, matches, rank }) => [id, value, matches, rank]);
  assert.equal(result.matchCount, 2);
  assert.equal(result.replayCount, 1);
  assert.deepEqual(ranking("trade-kills"), [
    ["a", 5, 2, 1],
    ["b", 5, 2, 1],
    ["c", 1, 1, 3],
  ]);
  assert.deepEqual(ranking("team-flashed"), [
    ["a", 4, 1, 1],
    ["b", 2, 1, 2],
  ]);
  assert.deepEqual(ranking("team-kills"), [
    ["a", 1, 1, 1],
    ["b", 0, 1, 2],
  ]);
  assert.deepEqual(ranking("spray-accuracy"), [
    ["a", 0.4, 2, 1],
    ["b", 0.2, 1, 2],
    ["c", 0.1, 1, 3],
  ]);
  assert.deepEqual(
    ranking("time-to-damage").map(([id, value]) => [id, formatExtraStat(value, "ms")]),
    [
      ["b", "400 ms"],
      ["a", "450 ms"],
    ],
  );
});
