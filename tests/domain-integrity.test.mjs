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
import { summarizePlayerMaps } from "../shared/player-maps.ts";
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
