import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../src/data/players.ts";
import { eras, milestones, comeback } from "../src/features/chronicle/history.ts";
const id = players[0].steamId;
const games = [0.1, 0.05, 0.05, 0, -0.1, 0.3].map((leetify_rating, i) => ({
  id: String(i),
  key: String(i),
  finishedAt: new Date(2026, 1, i + 1).toISOString(),
  stats: [{ steam64_id: id, initial_team_number: 2, leetify_rating }],
}));
test("career windows compare five recorded ratings in chronological order", () => {
  const { windows, prime } = eras([...games].reverse(), id);
  assert.equal(prime, 1);
  assert.equal(windows.length, 2);
  assert.equal(windows[0].adr, undefined);
  assert.equal(windows[0].first.id, "0");
  const marks = milestones(games, {}, {}).find((s) => s.title === "Peak rating");
  assert.equal(marks.current[0].value, 0.3);
  assert.equal(marks.past.length, 1);
});
test("comebacks require the full result including score and sequence", () => {
  const game = { ...games[0], teamScore: [2, 1], previousIds: ["old"] };
  const rounds = {
    old: { results: ["opponent", "main", "main"].map((winner, i) => ({ number: i + 1, winner })) },
  };
  assert.equal(comeback(game, rounds), 1);
  rounds.old.results[0].winner = "main";
  assert.equal(comeback(game, rounds), undefined);
  rounds.old.results.pop();
  assert.equal(comeback(game, rounds), undefined);
});
import { ballots } from "../src/features/team-room/ballots.ts";
test("one owner counts once across match aliases", () => {
  const vote = { owner: id, kind: "vote", ref: "mvp:old", created: "2026-01-01", body: "a" };
  const recent = { ...vote, ref: "mvp:new", created: "2026-01-02", body: "b" };
  assert.deepEqual(
    ballots([recent, vote, { ...vote, ref: "reaction:old", owner: "other" }], "mvp", new Set(["old", "new"])),
    [recent],
  );
});
test("same match provisional marks never enter historical records", () => {
  const game = {
    ...games[0],
    stats: players.slice(0, 4).map((p, i) => ({ steam64_id: p.steamId, total_kills: [20, 25, 30, 30][i] })),
  };
  const marks = milestones([game], {}, {}).find((s) => s.title === "Eliminations");
  assert.equal(marks.current.length, 2);
  assert.deepEqual(marks.past, []);
});
import { mapUpset } from "../src/features/chronicle/history.ts";
test("weekly map upsets only use prior scores in the same mode", () => {
  const all = games.map((g) => ({ ...g, map: "de_dust2", teamScore: [1, 13] }));
  all[5].teamScore = [13, 1];
  assert.equal(mapUpset(all, [all[5]]).wins, 0);
  all[1].mode = "other";
  assert.equal(mapUpset(all, [all[5]]), undefined);
});
