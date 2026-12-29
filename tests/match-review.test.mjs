import assert from "node:assert/strict";
import { test } from "node:test";
import { players } from "../shared/players.ts";
import { buildMatchReview, impactComparison } from "../src/data/match-review.ts";
import { scoreboardStats } from "../src/data/match-scoreboard.ts";
import { buildHeadToHead } from "../src/replay/head-to-head.ts";

const id = "71412353-2751-4e71-bd3d-fb19649602a2";
const rosterPlayer = {
  name: "Brotato",
  steam64_id: "76561198285667407",
  initial_team_number: 3,
  total_kills: 5,
  total_deaths: 1,
  total_assists: 2,
  leetify_rating: 0.06,
};
const summary = {
  id,
  map_name: "de_nuke",
  finished_at: "2026-12-12T02:00:00Z",
  data_source: "matchmaking",
  stats: [
    rosterPlayer,
    { ...rosterPlayer, steam64_id: players[1].steamId, name: players[1].name, total_kills: 1 },
  ],
  team_scores: [
    { team_number: 2, score: 1 },
    { team_number: 3, score: 1 },
  ],
};
const rosterRound = (side) => ({ name: "brotato", side, kills: 1, deaths: 0, assists: 1, buys: [] });
const teammateRound = (side) => ({ ...rosterRound(side), name: players[1].name });
const opponentRound = (side) => ({ name: "Opponent", side, kills: 1, deaths: 1, assists: 0, buys: [] });
const demo = {
  map: "de_nuke",
  rounds: [
    {
      number: 1,
      duels: [],
      economy: { winner: "CT", players: [rosterRound("CT"), teammateRound("CT"), opponentRound("T")] },
    },
    {
      number: 2,
      duels: [],
      economy: { winner: "CT", players: [rosterRound("T"), teammateRound("T"), opponentRound("CT")] },
    },
  ],
};

test("official stats remain available when a match has no synced demo", () => {
  const review = buildMatchReview(id, summary);
  assert.equal(review.outcome, "Draw");
  assert.equal(review.mainPlayers[0].total_kills, 5);
  assert.equal(review.mainPlayers[0].competition, undefined);
  assert.equal(review.opponentPlayers.length, 0);
  assert.deepEqual(review.rounds, []);
  assert.ok(impactComparison.some((column) => column.id === "opening-wins"));
  assert.ok(!scoreboardStats.some((column) => column.id === "opening-wins"));
});

test("a review with missing scores retains its lineup without displaying an invented score", () => {
  const review = buildMatchReview(id, { ...summary, team_scores: undefined });
  assert.equal(review.mainPlayers[0].total_kills, 5);
  assert.equal(review.mainScore, undefined);
  assert.equal(review.opponentScore, undefined);
  assert.equal(review.outcome, undefined);
});

test("demo lineups add K/D/A without overwriting feed stats and track team identity across a side switch", () => {
  const competition = [{ name: "brotato", initialSide: "CT", openingWins: 1, openingLosses: 0, clutchWins: 1 }];
  const review = buildMatchReview(id, summary, demo, competition);
  assert.equal(review.mainPlayers.length, 2);
  assert.equal(review.mainPlayers[0].total_kills, 5);
  assert.deepEqual(review.mainPlayers[0].competition, competition[0]);
  const [opponent] = review.opponentPlayers;
  assert.deepEqual([opponent.total_kills, opponent.total_deaths, opponent.total_assists], [2, 2, 0]);
  assert.equal(opponent.leetify_rating, null);
  assert.ok(review.recovered.has(opponent.steam64_id));
  assert.deepEqual(
    review.rounds.map((round) => [round.side, round.winner]),
    [
      ["CT", "main"],
      ["T", "opponent"],
    ],
  );
  assert.equal(buildMatchReview(id, undefined, demo).outcome, "Draw");
  assert.equal(buildMatchReview(id, summary, { ...demo, rounds: demo.rounds.slice(1) }).opponentPlayers.length, 0);
});

test("head-to-head records invert across players and keep their identity after a side switch", () => {
  const left = { id: "1", name: "Brotato", side: "CT" };
  const right = { id: "2", name: "Other", side: "T" };
  const duel = { attacker: left, victim: right, weapon: "ak47", seconds: 5.2 };
  const [first, second] = buildHeadToHead([
    { number: 1, duels: [duel, { ...duel, victim: { ...right, side: "CT" } }] },
    {
      number: 13,
      duels: [{ ...duel, attacker: { ...right, side: "CT" }, victim: { ...left, side: "T" }, seconds: 25 }],
    },
  ]);
  assert.deepEqual(first.opponents[0], {
    id: "2",
    name: "Other",
    wins: 1,
    losses: 1,
    events: [
      { round: 1, ms: 5200, won: true, weapon: "ak47" },
      { round: 13, ms: 25000, won: false, weapon: "ak47" },
    ],
  });
  assert.deepEqual(
    second.opponents[0].events.map((event) => event.won),
    [false, true],
  );
});

test("details keep distinct sides and unnamed players without claiming a Nupix result", () => {
  const match = {
    ...summary,
    stats: [
      rosterPlayer,
      rosterPlayer,
      { ...rosterPlayer, steam64_id: "other", name: null, initial_team_number: 2 },
      { ...rosterPlayer, steam64_id: "unknown", name: "", initial_team_number: null },
    ],
  };
  const review = buildMatchReview(id, match);
  assert.equal(review.outcome, undefined);
  assert.deepEqual(
    review.detailTeams.map((t) => [t.name, t.rows.map((p) => p.name)]),
    [
      ["Team 1", ["Player 3"]],
      ["Team 2", ["Brotato"]],
      ["Side unknown", ["Player 4"]],
    ],
  );
  const oriented = buildMatchReview(id, { ...match, stats: match.stats.concat(summary.stats[1]) });
  assert.deepEqual(
    oriented.detailTeams.map((t) => [t.name, t.rows.length]),
    [
      ["Nupix side", 2],
      ["Opponents", 1],
      ["Side unknown", 1],
    ],
  );
});
