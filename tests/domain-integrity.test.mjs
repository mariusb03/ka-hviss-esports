import assert from "node:assert/strict";
import { test } from "node:test";
import { playerReport } from "../server/application/playerService.ts";
import { getTeamMatches } from "../server/application/teamMatches.ts";
import { groupMatches } from "../server/domain/match/matchAggregation.ts";
import { findMatchGroup, matchGroupKey } from "../server/domain/match/matchIdentity.ts";
import { leaderboardMapResult, teamMatchesNewestFirst } from "../server/domain/match/matchRules.ts";
import { getMatchResult, getRatingChange } from "../server/domain/playerReport.ts";
import { buildPersonalForm } from "../server/domain/rating/personalForm.ts";
import {
  buildPremierHistory,
  buildRatingMap,
  summarizePremierForm,
} from "../server/domain/rating/premierRating.ts";
import { pairPlayerMaps, summarizePlayerMaps } from "../shared/player-maps.ts";
import { finiteRatio } from "../shared/statistics.ts";
import { players } from "../shared/players.ts";

const ids = new Set(["a", "b"]);
const player = (steam64_id, scores = {}) => ({
  steam64_id,
  initial_team_number: 2,
  total_kills: 10,
  total_deaths: 5,
  total_hs_kills: 5,
  leetify_rating: 1,
  ...scores,
});
const match = (day, extra = {}) => ({
  id: `match-${day}`,
  finished_at: `2026-11-${String(day).padStart(2, "0")}`,
  data_source: "matchmaking",
  map_name: "de_nuke",
  stats: [player("a"), player("b")],
  team_scores: [
    { team_number: 2, score: 13 },
    { team_number: 3, score: 0 },
  ],
  ...extra,
});

test("source and fallback namespaces cannot collide, including in direct lookup", () => {
  const steam = match(1, { data_source_match_id: "match-2" });
  const fallback = match(2);
  const faceit = { ...steam, id: "different", data_source: "faceit" };
  const history = { steamId: "a", matches: [steam, fallback, faceit] };
  const results = [{ ...history, ratings: new Map(), form: new Map() }];
  assert.equal(groupMatches(results).size, 3);
  assert.equal(findMatchGroup([history], "different").key, matchGroupKey(faceit));
  assert.notEqual(matchGroupKey(faceit), matchGroupKey(steam));
});

test("a cross-mode source ID does not reserve another mode's personal-form key", () => {
  const prior = Array.from({ length: 5 }, (_, i) => match(i + 1));
  const other = match(6, { data_source: "faceit", data_source_match_id: "shared" });
  const current = match(7, { data_source_match_id: "shared", stats: [player("a", { leetify_rating: 3 })] });
  assert.deepEqual(buildPersonalForm([...prior, other, current], "a").get(matchGroupKey(current)), {
    matches: 5,
    delta: 2,
  });
});

test("chronological feeds omit undated matches but direct match IDs still resolve", async () => {
  const stats = players.slice(0, 2).map(({ steamId }) => player(steamId));
  const good = match(1, { stats });
  const undated = match(2, { stats, finished_at: "invalid" });
  const client = { profile: async () => ({}), matches: async () => [undated, good] };
  const recent = await getTeamMatches(client, { kind: "recent", limit: 9 });
  assert.deepEqual(
    recent.matches.map(({ id }) => id),
    [good.id],
  );
  const leaderboard = await getTeamMatches(client, { kind: "leaderboards" });
  assert.deepEqual(
    leaderboard.rows().map(({ id }) => id),
    [good.id],
  );
  const direct = await getTeamMatches(client, { kind: "single", matchId: undated.id });
  assert.equal(direct.match.id, undated.id);
});

test("a duplicate roster player cannot qualify or create a leaderboard majority", () => {
  const repeated = match(1, { stats: [player("a"), player("a")] });
  assert.deepEqual(teamMatchesNewestFirst([repeated], ids), []);
  assert.equal(leaderboardMapResult(repeated, repeated.stats), undefined);
  const opposing = match(2, { stats: [player("a"), player("b", { initial_team_number: 3 })] });
  assert.deepEqual(teamMatchesNewestFirst([opposing], ids), [opposing]);
  assert.equal(leaderboardMapResult(opposing, opposing.stats), undefined);
});

test("incomplete scores are unknown, while zero scores and draws are real outcomes", () => {
  const expected = { result: "UNKNOWN", playerScore: null, opponentScore: null };
  for (const team_scores of [
    undefined,
    [{ team_number: 2, score: 13 }],
    [
      { team_number: 2, score: 13 },
      { team_number: 2, score: 8 },
    ],
    [
      { team_number: 2, score: Infinity },
      { team_number: 3, score: 8 },
    ],
  ]) {
    const incomplete = match(3, { team_scores });
    assert.deepEqual(getMatchResult(incomplete, "a"), expected);
    assert.equal(leaderboardMapResult(incomplete, incomplete.stats), undefined);
  }
  assert.deepEqual(getMatchResult(match(3), "absent"), expected);
  assert.deepEqual(getMatchResult(match(3), "a"), { result: "WIN", playerScore: 13, opponentScore: 0 });
  const draw = match(4, {
    team_scores: [
      { team_number: 2, score: 0 },
      { team_number: 3, score: 0 },
    ],
  });
  assert.deepEqual(getMatchResult(draw, "a"), { result: "DRAW", playerScore: 0, opponentScore: 0 });
});

test("reports tolerate missing scores and exclude undated rows from chronological samples", () => {
  const unknown = match(2, { team_scores: undefined });
  const undated = match(3, { finished_at: "invalid", stats: [player("a", { total_kills: 900 })] });
  const report = playerReport({ profile: {}, matches: [undated, unknown, match(1)] }, "a");
  assert.deepEqual(
    report.detailedMatches.map(({ id, result }) => [id, result]),
    [
      [unknown.id, "UNKNOWN"],
      ["match-1", "WIN"],
    ],
  );
  assert.equal(report.mapPerformance.size, 1);
  assert.equal(report.summary.kd, 2);
});

test("rate calculations use complete input pairs and keep real zero values", () => {
  const games = [
    match(1, { stats: [player("a", { total_kills: 0, total_deaths: 5, total_hs_kills: 0 })] }),
    match(2, { stats: [player("a", { total_kills: 10, total_deaths: 5, total_hs_kills: 5 })] }),
    match(3, { stats: [player("a", { total_kills: 30, total_deaths: undefined, total_hs_kills: NaN })] }),
    match(4, { stats: [player("a", { total_kills: null, total_deaths: 12, total_hs_kills: 4 })] }),
  ];
  const report = playerReport({ profile: {}, matches: games }, "a");
  assert.equal(report.summary.kd, 1);
  assert.equal(report.summary.hsPercentage, 50);
  assert.equal(summarizePlayerMaps(games, "a").rows[0].kd, 1);
  assert.equal(summarizePlayerMaps(games, "a").rows[0].games, 4);
});

test("all Premier views use one valid point per ID and resolve repeated copies consistently", () => {
  const point = (id, date, rank) => ({ id, finished_at: date, rank, rank_type: 11 });
  const recent_matches = [
    point("same", "2026-11-04", 12000),
    point("older", "2026-11-01", 12000),
    point("same", "2026-11-02", 10000),
    point("same", "2026-11-04", 13000),
    point("undated", "invalid", 99999),
    point("overflow", "2026-11-06", Infinity),
    point("end", "2026-11-07", 12500),
  ];
  const expected = [
    ["older", 12000],
    ["same", 12000],
    ["end", 12500],
  ];
  const points = (history) => history.map(({ id, rating }) => [id, rating]);
  assert.deepEqual(points(buildPremierHistory(recent_matches).history), expected);
  assert.deepEqual(points(summarizePremierForm({ recent_matches }).history), expected);
  assert.deepEqual(
    [...buildRatingMap(recent_matches)],
    [
      ["end", { before: 12000, after: 12500, change: 500 }],
      ["same", { before: 12000, after: 12000, change: 0 }],
      ["older", { before: null, after: 12000, change: null }],
    ],
  );
  assert.deepEqual(getRatingChange(recent_matches, 12500, 1, Date.parse("2026-11-06")), {
    value: 500,
    available: true,
  });
});

test("score validation excludes invalid sides and fractional or negative rounds from every scored sample", () => {
  const valid = { team_number: 3, score: 0 };
  for (const entry of [
    { team_number: 0, score: 1 },
    { team_number: 2.5, score: 1 },
    { team_number: 2, score: -1 },
    { team_number: 2, score: 1.5 },
  ]) {
    const invalid = match(1, { team_scores: [entry, valid] });
    assert.deepEqual(getMatchResult(invalid, "a"), { result: "UNKNOWN", playerScore: null, opponentScore: null });
    assert.equal(leaderboardMapResult(invalid, invalid.stats), undefined);
    assert.deepEqual(summarizePlayerMaps([invalid], "a"), { size: 0, rows: [] });
  }
});

test("map samples ignore incomplete damage pairs, weight by rounds and order equal map counts by name", () => {
  const game = (day, map_name, total_damage, rounds_count) =>
    match(day, { map_name, stats: [player("a", { total_damage, rounds_count })] });
  const { rows } = summarizePlayerMaps(
    [
      game(1, "de_nuke", 2600, 26),
      game(2, "de_nuke", 0, 13),
      game(3, "de_nuke", 500, 0),
      game(4, "de_cache", null, 20),
      game(5, "de_cache", 1000, null),
      game(6, "de_cache", 0, 20),
    ],
    "a",
  );
  assert.deepEqual(
    rows.map((r) => [r.name, r.games, r.adr]),
    [
      ["de_cache", 3, 0],
      ["de_nuke", 3, 2600 / 39],
    ],
  );
  for (const [left, right] of [
    [rows, []],
    [[], rows],
    [[rows[1]], [rows[0]]],
  ]) {
    assert.deepEqual(
      pairPlayerMaps(left, right).map((r) => r.name),
      ["de_cache", "de_nuke"],
    );
  }
  assert.equal(finiteRatio(Number.MAX_VALUE, 0.5), null);
});

test("Premier change includes the exact cutoff but excludes newer results by one millisecond", () => {
  const now = Date.parse("2026-12-15T00:00:00Z");
  const points = [
    { id: "at", rank_type: 11, rank: 12000, finished_at: "2026-12-08T01:00:00+01:00" },
    { id: "after", rank_type: 11, rank: 12100, finished_at: "2026-12-08T00:00:00.001Z" },
  ];
  assert.deepEqual(getRatingChange(points, 12000, 7, now), { available: true, value: 0 });
  assert.deepEqual(getRatingChange(points, 12000, 7, now - 1), { available: false, value: null });
  assert.deepEqual(getRatingChange(points, 12000, 7, now + 1), { available: true, value: -100 });
});

test("distinct Premier IDs at the same instant follow the provider order of their retained copies", () => {
  const point = (id, rank, finished_at = "2026-12-10T00:00:00Z") => ({ id, rank, rank_type: 11, finished_at });
  const recent_matches = [
    point("corrected", 9900, "2026-12-09"),
    point("first", 10100),
    point("corrected", 10000, "2026-12-10T01:00:00+01:00"),
  ];
  const form = summarizePremierForm({ recent_matches });
  assert.deepEqual(
    form.history.map((p) => p.id),
    ["first", "corrected"],
  );
  assert.deepEqual(
    form.recent.map((p) => [p.id, p.change]),
    [
      ["corrected", -100],
      ["first", null],
    ],
  );
  assert.deepEqual(buildRatingMap(recent_matches).get("corrected"), { before: 10100, after: 10000, change: -100 });
});
