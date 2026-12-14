import assert from "node:assert/strict";
import { test } from "node:test";
import { matchGroupKey } from "../server/domain/match/matchIdentity.ts";
import { buildPersonalForm } from "../server/domain/rating/personalForm.ts";
import { buildPremierHistory, buildRatingMap, isPremierMatch } from "../server/domain/rating/premierRating.ts";

function game(day, score, mode = "matchmaking") {
  return {
    id: `game-${day}`,
    finished_at: `2026-11-${String(day).padStart(2, "0")}`,
    data_source: mode,
    stats: [
      { steam64_id: "guest", leetify_rating: 99 },
      { steam64_id: "owner", leetify_rating: score },
    ],
  };
}

test("personal form starts after five earlier scores for that player in the same mode", () => {
  assert.equal(buildPersonalForm([], "owner").size, 0);
  const games = Array.from({ length: 5 }, (_, i) => game(i + 1, i));
  assert.equal(buildPersonalForm(games, "owner").size, 0);
  const mixed = [...games, game(6, 90, "faceit"), game(7, 1)].reverse();
  assert.deepEqual(
    [...buildPersonalForm(mixed, "owner")],
    [[matchGroupKey(game(7, 1)), { delta: -1, matches: 5 }]],
  );
  assert.equal(buildPersonalForm(mixed, "missing").size, 0);
});

test("form drops the oldest score only after twenty prior matches and leaves input order intact", () => {
  const games = Array.from({ length: 22 }, (_, i) => game(i + 1, i + 1)).reverse();
  const form = buildPersonalForm(Object.freeze(games), "owner");
  assert.equal(form.size, 17);
  assert.deepEqual(form.get(matchGroupKey(game(20, 20))), { delta: 10, matches: 19 });
  assert.deepEqual(form.get(matchGroupKey(game(21, 21))), { delta: 10.5, matches: 20 });
  assert.deepEqual(form.get(matchGroupKey(game(22, 22))), { delta: 10.5, matches: 20 });
});

test("invalid dates are skipped before deduplication, missing scores still reserve a group key", () => {
  const games = [
    { ...game(1, 100), finished_at: "invalid" },
    game(1, 2),
    { ...game(2, null), data_source_match_id: "dup" },
    { ...game(3, 100), data_source_match_id: "dup" },
    game(4, NaN),
    game(5, Infinity),
    game(6, undefined),
    game(7, 2),
    game(8, 2),
    game(9, 2),
    game(10, 2),
    { ...game(11, 5), data_source_match_id: "shared" },
    { ...game(12, 50), data_source_match_id: "shared" },
  ];
  assert.deepEqual(
    [...buildPersonalForm(games, "owner")],
    [[matchGroupKey(games.at(-2)), { delta: 3, matches: 5 }]],
  );
});

function ranked(day, rank, leetify_rating) {
  return {
    id: String(day),
    finished_at: `2026-11-0${day}`,
    rank,
    rank_type: 11,
    leetify_rating,
    outcome: "loss",
    map_name: "de_train",
  };
}

test("both Premier calculations require type 11, a finite positive rank and a valid date", () => {
  const unrated = [ranked(1, 0), ranked(2, -1), { ...ranked(3, 1234), rank_type: 10 }, ranked(4, Infinity)];
  for (const match of unrated) assert.equal(isPremierMatch(match), false);
  for (const games of [[], [...unrated, { ...ranked(1, 1234), finished_at: "invalid" }]]) {
    assert.deepEqual(buildPremierHistory(games), { history: [], recentLeetify: null });
    assert.equal(buildRatingMap(games).size, 0);
  }
});

test("Premier changes compare with the next older qualifying rank, history runs oldest first", () => {
  const games = Object.freeze([ranked(3, 1300), ranked(1, 1200), ranked(4, 1250), ranked(2, 0)]);
  assert.deepEqual(
    [...buildRatingMap(games)],
    [
      ["4", { before: 1300, after: 1250, change: -50 }],
      ["3", { before: 1200, after: 1300, change: 100 }],
      ["1", { before: null, after: 1200, change: null }],
    ],
  );
  const { history, recentLeetify } = buildPremierHistory(games);
  assert.deepEqual(
    history.map((point) => point.id),
    ["1", "3", "4"],
  );
  assert.deepEqual(history[0], {
    id: "1",
    date: "2026-11-01",
    rating: 1200,
    outcome: "loss",
    mapName: "de_train",
  });
  assert.equal(recentLeetify, null);
});

test("duplicate Premier IDs retain the latest valid copy without inventing an earlier rating", () => {
  const games = [ranked(1, 100), { ...ranked(2, 200), id: "1" }];
  assert.deepEqual([...buildRatingMap(games)], [["1", { before: null, after: 200, change: null }]]);
  assert.deepEqual(
    buildPremierHistory(games).history.map((point) => point.rating),
    [200],
  );
});

test("recent Leetify average excludes non-finite ratings without reaching outside the latest five", () => {
  const games = [100, Infinity, null, 0, NaN, -1].map((score, i) => ranked(i + 1, 1000, score));
  assert.equal(buildPremierHistory(games.reverse()).recentLeetify, -0.5);
});
