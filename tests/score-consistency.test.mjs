import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../shared/players.ts";
import { leaderboardMapResult, rosterStats } from "../server/domain/match/matchRules.ts";
import { matchSummary, rosterIds } from "../src/data/team-match.ts";
import { buildMatchReview } from "../src/data/match-review.ts";
import { matchTags } from "../src/features/matches/match-tags.ts";

const row = (index, side) => ({
  steam64_id: players[index].steamId,
  name: players[index].name,
  initial_team_number: side,
});
const a = row(0, 2),
  b = row(1, 2),
  c = row(2, 3),
  d = row(3, 3);
const guest = { ...b, steam64_id: "guest" };
const scores = [
  { team_number: 2, score: 13 },
  { team_number: 3, score: 0 },
];

test("the same evidence orients feed, review and leaderboard regardless of score order", () => {
  for (const team_scores of [scores, scores.toReversed()]) {
    for (const [stats, result, outcome] of [
      [[a, b, c], [13, 0], "Win"],
      [[a, c, d], [0, 13], "Loss"],
      [[a, b, b, c], [13, 0], "Win"],
    ]) {
      const match = { stats, team_scores };
      assert.deepEqual(leaderboardMapResult(match, rosterStats(match, rosterIds)), result);
      assert.equal(matchSummary(match).outcome, outcome);
      assert.equal(matchSummary(match).score, result.join("–"));
      const review = buildMatchReview("id", match);
      assert.equal(review.outcome, outcome);
      assert.deepEqual([review.mainScore, review.opponentScore], result);
    }
  }
});

test("split, duplicate, guest and missing side rows never invent a result or hide a player", () => {
  for (const team_scores of [scores, scores.toReversed()]) {
    for (const stats of [
      [a, c],
      [a, c, a],
      [a, b, c, d],
      [a],
      [a, guest],
      [a, row(1, undefined)],
      [a, row(1, 9)],
    ]) {
      const match = { team_scores, stats };
      assert.equal(leaderboardMapResult(match, rosterStats(match, rosterIds)), undefined);
      assert.deepEqual(matchSummary(match), { score: "—", outcome: "Unknown", main: undefined });
      assert.deepEqual(matchTags(match), []);
      const review = buildMatchReview("id", match, {
        rounds: [{ number: 1, economy: { winner: "T", players: [{ name: a.name, side: "T" }] } }],
      });
      assert.equal(review.oriented, false);
      assert.equal(review.outcome, undefined);
      assert.equal(review.rounds[0].winner, undefined);
      assert.equal(review.mainPlayers.length + review.opponentPlayers.length, stats.length);
    }
  }
});
