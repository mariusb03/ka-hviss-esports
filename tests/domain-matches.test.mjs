import assert from "node:assert/strict";
import { test } from "node:test";
import { groupMatches } from "../server/domain/match/matchAggregation.ts";
import { findMatchGroup, leaderboardKey, matchGroupKey } from "../server/domain/match/matchIdentity.ts";
import { leaderboardMapResult, rosterStats, teamMatchesNewestFirst } from "../server/domain/match/matchRules.ts";

const roster = new Set(["a", "b", "c", "d"]);
const row = (steam64_id, initial_team_number = 2) => ({ steam64_id, initial_team_number });
const match = (id, stats, sourceId) => ({
  id,
  stats,
  data_source_match_id: sourceId,
  data_source: "matchmaking",
  finished_at: "2026-11-03",
  map_name: "de_nuke",
  team_scores: [
    { team_number: 2, score: 11 },
    { team_number: 3, score: 13 },
  ],
});
const result = (steamId, matches, ratings = [], form = []) => ({
  steamId,
  matches,
  ratings: new Map(ratings),
  form: new Map(form),
});

test("direct lookup accepts either teammate ID, retains full histories and selects only that group", () => {
  const first = result("a", [match("old", []), match("one", [row("a")], "source")]);
  const second = result("b", [match("two", [row("b")], "source")]);
  const histories = [first, second, result("c", [match("other", [])])];
  const key = matchGroupKey(first.matches[1]);
  for (const id of ["one", "two"]) {
    const group = findMatchGroup(histories, id);
    assert.deepEqual(group, { key, histories: [first, second] });
    const grouped = groupMatches(group.histories, group.key);
    assert.deepEqual([...grouped.keys()], [key]);
    assert.equal(grouped.get(key).id, "one");
  }
  assert.equal(findMatchGroup(histories, "source"), undefined);
  assert.equal(findMatchGroup([], "missing"), undefined);
});

test("the feed separates sources while public leaderboard keys retain their format", () => {
  const one = match("one", [row("a")], "same");
  const two = { ...match("two", [row("b")], "same"), data_source: "faceit" };
  assert.notEqual(matchGroupKey(one), matchGroupKey(two));
  assert.equal(groupMatches([result("a", [one, two])]).size, 2);
  assert.equal(leaderboardKey(one), "matchmaking:same");
  assert.equal(leaderboardKey(two), "faceit:same");
  const fallback = match("local", [], "");
  assert.equal(matchGroupKey(fallback), matchGroupKey({ ...fallback, data_source_match_id: undefined }));
  assert.equal(leaderboardKey(fallback), "local");
});

test("merging enriches only owners, preserves the first metadata and appends unseen players without mutating input", () => {
  const first = match("one", [row("a"), { ...row("b"), total_kills: 7 }, row("guest")], "key");
  const second = {
    ...match("two", [{ ...row("b"), total_kills: 50 }, row("c"), row("a")], "key"),
    map_name: "other",
  };
  const key = matchGroupKey(first);
  const results = [
    result("a", [first], [["one", { before: null, after: 800, change: null }]], [[key, { delta: 1, matches: 9 }]]),
    result("b", [second], [["two", { before: 900, after: 900, change: 0 }]], [[key, { delta: 0, matches: 5 }]]),
  ];
  const before = structuredClone(results);
  const grouped = groupMatches(results).get(key);
  assert.deepEqual(results, before);
  assert.notEqual(grouped, first);
  assert.notEqual(grouped.stats, first.stats);
  assert.notEqual(grouped.stats[1], first.stats[1]);
  assert.notEqual(grouped.stats[3], second.stats[1]);
  assert.equal(grouped.team_scores, first.team_scores);
  assert.equal(grouped.map_name, "de_nuke");
  assert.equal(grouped.stats[1].total_kills, 7);
  assert.deepEqual(
    grouped.stats.map((player) => [
      player.steam64_id,
      player.cs_rating_before,
      player.cs_rating_after,
      player.cs_rating_change,
      player.form_delta,
      player.form_matches,
    ]),
    [
      ["a", null, 800, null, 1, 9],
      ["b", 900, 900, 0, 0, 5],
      ["guest", null, null, null, null, undefined],
      ["c", null, null, null, null, undefined],
    ],
  );
});

test("rating and form fill gaps independently and later copies cannot replace a zero delta", () => {
  const copy = match("one", [row("a")]);
  const key = matchGroupKey(copy);
  const grouped = groupMatches([
    result("a", [copy], [], [[key, { delta: 0, matches: 8 }]]),
    result("a", [copy], [["one", { before: 900, after: 800, change: -100 }]]),
    result("a", [copy], [["one", { before: 50, after: 100, change: 50 }]], [[key, { delta: 1, matches: 20 }]]),
  ]);
  assert.deepEqual(grouped.get(key).stats[0], {
    ...row("a"),
    cs_rating_before: 900,
    cs_rating_after: 800,
    cs_rating_change: -100,
    form_delta: 0,
    form_matches: 8,
  });
});

test("eligibility counts distinct roster players across sides and keeps newest-first order", () => {
  const split = match("split", [row("a"), row("b", 3), row("guest")]);
  const repeated = match("repeated", [row("a"), row("a")]);
  const old = { ...match("old", [row("a"), row("c")]), finished_at: "2026-11-01" };
  const solo = match("solo", [row("a"), row("guest")]);
  assert.deepEqual(rosterStats(split, roster), [row("a"), row("b", 3)]);
  assert.deepEqual(teamMatchesNewestFirst([old, split, solo, repeated], roster), [split, old]);
});

test("leaderboard score needs exactly two teams and an outright majority with at least two roster rows", () => {
  const game = match("one", []);
  const pair = [row("a"), row("b")];
  assert.deepEqual(leaderboardMapResult(game, [...pair, row("c", 3)]), [11, 13]);
  assert.deepEqual(leaderboardMapResult(game, [row("a", 3), row("b", 3)]), [13, 11]);
  assert.equal(leaderboardMapResult(game, [row("a")]), undefined);
  assert.equal(leaderboardMapResult(game, [...pair, row("c", 3), row("d", 3)]), undefined);
  assert.equal(leaderboardMapResult({ ...game, team_scores: [] }, pair), undefined);
  assert.equal(leaderboardMapResult({ ...game, team_scores: undefined }, pair), undefined);
});
