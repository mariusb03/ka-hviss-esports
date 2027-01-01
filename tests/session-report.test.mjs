import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../src/data/players.ts";
import { sessions, locate, report, summary } from "../src/features/sessions/report.ts";
const game = (hour, teamScore = [13, 10]) => ({
  id: String(hour),
  key: String(hour),
  map: "de_inferno",
  finishedAt: new Date(Date.UTC(2026, 1, 1, hour)).toISOString(),
  teamScore,
  stats: players.slice(0, 2).map((p) => ({ steam64_id: p.steamId, initial_team_number: 2, leetify_rating: 0 })),
});
test("session reports follow aliases, group across midnight and ignore invalid history", () => {
  const groups = sessions([
    game(25),
    game(28),
    { ...game(23), previousIds: ["old"] },
    { ...game(27), finishedAt: "invalid" },
    { ...game(26), stats: [] },
  ]);
  assert.deepEqual(
    groups.map((list) => list.map((g) => g.id)),
    [["28"], ["23", "25"]],
  );
  assert.equal(locate(groups, "old"), 1);
  assert.equal(locate(groups, "missing"), -1);
});
test("session reports preserve zero, ties and missing values", () => {
  const r = report([game(1, [12, 12]), game(2, null)], {});
  assert.equal(r.record, "0W · 0L · 1D · 1 pending");
  assert.equal(r.awards[0].winners.length, 2);
  assert.equal(r.table[0].openings, undefined);
  assert.equal(r.duos.length, 1);
  assert.equal(r.span, 60);
  assert.match(summary(r, "@everyone", "https://example.org", true), /Partial history/);
  assert.doesNotMatch(summary(r, "@everyone", "x", true), /@everyone/);
  assert.match(summary(report([game(1)], {}), "date", "url", false), /1 game ·/);
});
test("session MVP requires enough rated games and duos require shared sides", () => {
  const games = [game(1, [1, 13]), game(2), game(3)];
  games.forEach((g) => {
    g.stats[0].leetify_rating = -0.01;
    g.stats[1].leetify_rating = null;
  });
  games[0].stats[1].leetify_rating = 0.2;
  const r = report(games, {});
  assert.equal(r.minimum, 2);
  assert.deepEqual(r.awards[0].winners, [players[0]]);
  assert.match(r.story, /2 straight wins/);
  games[1].stats[1].leetify_rating = 0.3;
  games[1].stats[1].initial_team_number = 3;
  assert.equal(report(games, {}).duos.length, 0);
});
test("pending scores stay out of results and decimal ties share awards", () => {
  const games = [game(1, [0, 0]), game(2), game(3)];
  games.forEach((g, i) => {
    g.stats[0].leetify_rating = [0.1, 0.2, 0][i];
    g.stats[1].leetify_rating = [0.3, 0, 0][i];
    g.stats.push({ ...g.stats[0], steam64_id: players[2].steamId });
  });
  const r = report(games, {});
  assert.equal(r.record, "2W · 0L · 1 pending");
  assert.equal(r.awards[0].winners.length, 3);
  assert.equal(r.duos.length, 3);
  assert.match(report([games[0]], {}).story, /Waiting/);
});
