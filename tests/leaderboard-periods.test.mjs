import assert from "node:assert/strict";
import test from "node:test";
import {
  filterLeaderboardMatches,
  leaderboardYears,
  premierSeasonForMatch,
} from "../src/data/leaderboard-periods.ts";
import { buildExtraLeaders } from "../src/data/extra-match-stats.ts";

const player = "76561198285667407";
const match = (id, finishedAt, mode = "matchmaking") => ({
  id,
  finishedAt,
  mode,
  stats: [{ steam64_id: player, trade_kills_succeed: 5 }],
});

test("season filters use Valve's release times and skip Premier downtime", () => {
  assert.equal(premierSeasonForMatch(match("before launch", "2023-09-27T21:29:32Z")), undefined);
  assert.equal(premierSeasonForMatch(match("launch", "2023-09-27T21:29:33Z")), 1);
  assert.equal(premierSeasonForMatch(match("earlier", "2026-07-06T20:27:59Z")), 4);
  assert.equal(premierSeasonForMatch(match("downtime", "2026-07-08T22:50:42Z")), undefined);
  assert.equal(premierSeasonForMatch(match("season five", "2026-07-08T22:50:43Z")), 5);
  assert.equal(premierSeasonForMatch(match("later", "2026-12-12T00:00:00Z")), 5);
  assert.equal(
    premierSeasonForMatch(match("other mode", "2026-12-12T00:00:00Z", "matchmaking_competitive")),
    undefined,
  );
});

test("the year and season intersect, and all-time restores totals across modes", () => {
  const matches = [
    match("old", "2025-12-31T22:59:59Z"),
    match("new year in Oslo", "2025-12-31T23:00:00Z"),
    match("current Premier", "2026-07-09T00:00:00Z"),
    match("current Faceit", "2026-07-09T00:00:00Z", "faceit"),
  ];
  assert.deepEqual(leaderboardYears(matches), ["2026", "2025"]);
  assert.deepEqual(filterLeaderboardMatches(matches, "", undefined), matches);
  assert.deepEqual(
    filterLeaderboardMatches(matches, "2026").map((item) => item.id),
    ["new year in Oslo", "current Premier", "current Faceit"],
  );
  assert.deepEqual(
    filterLeaderboardMatches(matches, "", 3).map((item) => item.id),
    ["old", "new year in Oslo"],
  );
  const selected = filterLeaderboardMatches(matches, "2026", 3);
  assert.deepEqual(
    selected.map((item) => item.id),
    ["new year in Oslo"],
  );
  assert.deepEqual(filterLeaderboardMatches(matches, "2025", 5), []);
  const roster = new Map([[player, "Nupix player"]]);
  assert.equal(buildExtraLeaders(selected, new Map(), roster).rankings.get("trade-kills")[0].value, 5);
  assert.equal(buildExtraLeaders(matches, new Map(), roster).rankings.get("trade-kills")[0].value, 20);
});
