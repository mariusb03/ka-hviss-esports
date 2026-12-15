import test from "node:test";
import assert from "node:assert/strict";
import { issue, weekOf } from "../src/data/edition.ts";
import { players } from "../shared/players.ts";
import { buildExtraLeaders } from "../src/data/extra-match-stats.ts";
const game = {
  id: "x",
  teamScore: [13, 7],
  stats: players.slice(0, 5).map((p, i) => ({
    steam64_id: p.steamId,
    name: p.name,
    initial_team_number: 3,
    total_kills: 10 + i,
    dpr: 65 + i,
    flash_assist: 1,
    leetify_rating: i === 0 ? 0 : null,
  })),
};
const partial = { id: "y", stats: game.stats.slice(0, 1) };
test("weekly issues start Monday UTC", () => {
  assert.equal(weekOf("2026-12-14T00:59:59+01:00"), "2026-12-07");
  assert.equal(weekOf("2026-12-14T00:00:00Z"), "2026-12-14");
  assert.equal(weekOf("invalid"), "");
});
test("count full lineups and distinguish unreported scores and ratings from zero", () => {
  const summary = issue([game, partial]);
  assert.equal(summary.wins, 1);
  assert.equal(summary.scored, 1);
  assert.equal(summary.squad, 1);
  assert.equal(summary.table[0].impact, 0);
  assert.equal(summary.table[1].sample, 0);
  assert.equal(summary.assists, 6);
});
test("minimum games removes ineligible ADR leaders before ranking", () => {
  const rows = buildExtraLeaders(
    [game, partial],
    new Map(),
    new Map(players.map((p) => [p.steamId, p.name])),
    true,
    2,
  ).rankings.get("adr");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].value, 65);
});
