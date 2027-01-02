import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { players } from "../shared/players.ts";
import { mergeStatHistory } from "../src/data/match-stat-history.ts";
import { buildExtraLeaders } from "../src/data/extra-match-stats.ts";
import { matchDay } from "../src/data/leaderboard-periods.ts";
import { buildTeamMapRecord } from "../src/data/team-map-record.ts";
import { collection } from "../src/features/arcade/results.ts";
import { seasons } from "../src/features/ranked/ladder.ts";

const root = new URL("../src/data/stat-history/", import.meta.url);
const raw = readdirSync(root)
  .filter((file) => file.endsWith(".json"))
  .flatMap((file) => JSON.parse(readFileSync(new URL(file, root), "utf8")));
const games = mergeStatHistory(raw, []);
const names = new Map(players.map((p) => [p.steamId, p.name]));

test("every saved game survives projection once, retaining scores, participants and signed ratings", () => {
  assert.ok(raw.length);
  assert.equal(new Set(raw.map((g) => g.key)).size, raw.length);
  const ids = new Set();
  assert.equal(raw.length, games.length);
  for (const g of raw) {
    for (const id of [g.id, ...(g.previousIds ?? [])]) {
      assert.ok(!ids.has(id), id);
      ids.add(id);
    }
    const projected = games.find((m) => m.id === g.id);
    assert.ok(projected, g.id);
    assert.deepEqual(projected.teamScore, g.teamScore);
    if (g.teamScore)
      assert.ok(g.teamScore.length === 2 && g.teamScore.every((n) => Number.isSafeInteger(n) && n >= 0));
    assert.equal(projected.stats.length, g.stats.length);
    for (const row of g.stats) {
      const p = projected.stats.find((s) => s.steam64_id === row.steam64_id);
      assert.ok(p, g.id);
      assert.equal(p.leetify_rating, row.leetify_rating ?? undefined);
      assert.equal(p.initial_team_number, row.initial_team_number);
    }
  }
  const records = buildTeamMapRecord(games);
  for (const r of records) {
    const scores = raw.filter((g) => g.map === r.map && g.teamScore).map((g) => g.teamScore);
    assert.equal(r.played, scores.length);
    assert.equal(r.wins, scores.filter(([a, b]) => a > b).length);
    assert.equal(r.draws, scores.filter(([a, b]) => a === b).length);
    assert.equal(r.losses, scores.filter(([a, b]) => a < b).length);
  }
});

test("historical leaderboard samples, previous ranks and earned records reconcile independently", () => {
  const { rankings, previous } = buildExtraLeaders(games, new Map(), names);
  for (const [id] of names) {
    const rows = raw.flatMap((g) => g.stats.filter((p) => p.steam64_id === id));
    const samples = rows.map((p) => p.leetify_rating).filter(Number.isFinite);
    const entry = rankings.get("match-rating").find((r) => r.id === id);
    assert.equal(entry?.matches ?? 0, samples.length);
    if (entry)
      assert.ok(Math.abs(entry.value - (100 * samples.reduce((a, b) => a + b, 0)) / samples.length) < 1e-8);
    const { badges, records } = collection(games, id);
    for (const [index, key] of [
      "total_kills",
      "dpr",
      "total_hs_kills",
      "mvps",
      "trade_kills_succeed",
      "flash_assist",
    ].entries()) {
      const values = rows.map((r) => r[key]).filter((n) => Number.isFinite(n) && n >= 0);
      assert.equal(records[index].best?.value, values.length ? Math.max(...values) : undefined);
      assert.equal(
        badges[index].earned,
        values.some((n) => n >= badges[index].target),
      );
    }
  }
  for (const [key, rows] of rankings) {
    for (const r of rows) assert.equal(r.rank, 1 + rows.filter((o) => o.rank < r.rank).length);
    if (!rows.length) continue;
    const first = games.findIndex((g) => buildExtraLeaders([g], new Map(), names).rankings.get(key).length);
    assert.deepEqual(
      previous.get(key),
      buildExtraLeaders(games.slice(first + 1), new Map(), names).rankings.get(key),
    );
  }
});

test("Oslo date boundaries and all monthly Premier wins agree with raw team results", () => {
  assert.equal(matchDay("2026-12-31T23:01Z"), "2027-01-01");
  assert.equal(matchDay("2026-07-31T22:01Z"), "2026-08-01");
  assert.equal(matchDay("invalid"), "");
  const calendar = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Europe/Oslo",
  });
  const months = seasons(games, Date.parse(games[0].finishedAt) + 86400000);
  for (const { month, board } of months)
    for (const row of board) {
      const mine = raw.filter(
        (g) =>
          g.mode === "matchmaking" &&
          g.teamScore &&
          g.teamScore.some((n) => n > 0) &&
          calendar.format(Date.parse(g.finishedAt)).startsWith(month) &&
          g.stats.some((p) => p.steam64_id === row.player.steamId) &&
          new Set(g.stats.filter((p) => names.has(p.steam64_id)).map((p) => p.initial_team_number)).size === 1,
      );
      assert.equal(row.steps.length, mine.length, month + " " + row.player.name);
      assert.equal(row.wins, mine.filter((g) => g.teamScore[0] > g.teamScore[1]).length);
    }
});
