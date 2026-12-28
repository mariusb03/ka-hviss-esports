import { test } from "node:test";
import assert from "node:assert/strict";
import { collection, missions, spotlight, week, recordBreakers, display } from "../src/features/arcade/results.ts";
import { players } from "../shared/players.ts";
import type { ArchivedStatMatch } from "../src/data/match-stat-history.ts";
const monday = Date.parse("2026-12-28T00:00:00Z");
function game(time: number, kills: number): ArchivedStatMatch {
  return {
    key: String(time),
    id: String(time),
    finishedAt: new Date(time).toISOString(),
    map: "de_nuke",
    teamScore: [13, 2],
    stats: players
      .slice(0, 2)
      .map((p) => ({ steam64_id: p.steamId, name: p.name, initial_team_number: 2, total_kills: kills, dpr: 0 })),
  };
}
test("first measured record, first unlock and missing fields stay distinct", () => {
  const g = collection([game(monday + 3, 31), game(monday + 1, 25), game(monday + 2, 31)], players[0].steamId);
  assert.equal(g.records[0].best?.game.id, String(monday + 2));
  assert.equal(g.badges[0].unlock?.id, String(monday + 1));
  assert.equal(g.records[1].best?.value, 0);
  assert.equal(g.records[2].best, undefined);
  assert.equal(g.badges[2].available, false);
  assert.equal(
    collection([], players[0].steamId).badges.some((b) => b.earned),
    false,
  );
});
test("only same-side squad games inside the active UTC week count", () => {
  const opposed = game(monday + 1, 90);
  opposed.stats[0].initial_team_number = 3;
  const solo = game(monday + 2, 80);
  solo.stats.pop();
  const games = [game(monday - 1, 11), game(monday, 5), opposed, solo, game(monday + 10, 50)];
  const active = missions(games, new Date(monday + 5));
  assert.equal(active.start, monday);
  assert.equal(active.contributors.length, 2);
  assert.deepEqual(active.goals, missions([games[1]], new Date(monday + 5)).goals);
  const next = missions(games, new Date(monday + week));
  assert.equal(next.contributors.length, 0);
  assert.notDeepEqual(
    active.goals.map((g) => g.title),
    next.goals.map((g) => g.title),
  );
});
test("recap shares the lead and skips unmeasured and zero highlights", () => {
  const rows = game(monday, 21).stats;
  const scenes = spotlight([...rows, { ...rows[0], steam64_id: "guest", total_kills: 90 }]);
  assert.equal(scenes.length, 1);
  assert.equal(scenes[0].value, 21);
  assert.equal(scenes[0].leaders.length, 2);
  assert.deepEqual(spotlight([]), []);
});
test("recap records resolve previous IDs, exclude debut and ties and ignore future games", () => {
  const old = game(monday, 10);
  const current = { ...game(monday + 1, 11), previousIds: ["alias"] };
  assert.deepEqual(recordBreakers([current], "alias"), []);
  assert.deepEqual(
    recordBreakers([old, current, game(monday + 2, 30)], "alias").map((r) => r.label),
    ["Kills", "Kills"],
  );
  assert.deepEqual(recordBreakers([old, game(monday + 1, 10)], current.id), []);
});
test("non-Premier aces do not supply season evidence and close records are distinguishable", () => {
  const g = game(monday, 20);
  g.stats[0].multi5k = 1;
  const items = collection([g], players[0].steamId).badges;
  assert.equal(items.find((b) => b.label === "Season sweep")?.available, false);
  assert.equal(items.find((b) => b.label === "Full house")?.earned, true);
  assert.equal(display(99.99, 100), 99.99);
  assert.notEqual(display(90.01, 90.04), display(90.04, 90.01));
});
test("weekly record keeps draws, losses and unknown scores separate", () => {
  const games = [game(monday, 3), game(monday + 1, 2), game(monday + 2, 1), game(monday + 3, 0)];
  games[1].teamScore = [12, 12];
  games[2].teamScore = [6, 13];
  delete games[3].teamScore;
  const { played, wins, draws, losses, goals } = missions(games, new Date(monday + 4));
  assert.deepEqual([played, wins, draws, losses], [4, 1, 1, 1]);
  for (const goal of goals) assert.equal(goal.ids.size, goal.value ? 2 : 0);
});
