import { test } from "node:test";
import assert from "node:assert/strict";
import { form, story, estimate, veto } from "../src/data/career.ts";
import { players } from "../src/data/players.ts";
const team = players.slice(0, 5).map((p) => p.steamId);
const games = Array.from({ length: 10 }, (_, i) => ({
  map: i < 5 ? "A" : "B",
  finishedAt: "2026-11-" + String(10 + i),
  teamScore: i < 5 ? [1, 13] : [13, 7],
  stats: team.map((steam64_id) => ({ steam64_id, initial_team_number: 1, leetify_rating: i / 100 })),
}));
test("veto counts each map once per match and excludes opponents", () => {
  const mixed = { ...games[0], stats: games[0].stats.map((p, i) => ({ ...p, initial_team_number: i ? 2 : 1 })) };
  const list = veto([...games, mixed], team, ["A", "B"]);
  assert.equal(list[0].map, "B");
  assert.equal(list[1].full, 5);
  assert.equal(veto(games, team.slice(0, 1), ["A"])[0].n, 0);
});
test("career windows use date order and require ten rated matches", () => {
  assert.equal(form(games, team[0]).streak, 5);
  assert.equal(form(games, team[0]).delta, 5);
  assert.equal(form(games.slice(0, 9), team[0]).delta, undefined);
});
test("round stories suppress partial histories and locate a comeback", () => {
  assert.equal(story([{ number: 1 }]), undefined);
  const result = story(
    Array.from({ length: 7 }, (_, i) => ({ number: i + 1, winner: i < 3 ? "opponent" : "main" })),
  );
  assert.equal(result.longest, 4);
  assert.equal(result.end, 7);
  assert.match(result.title, /3 rounds down/);
});
test("post-plant estimates allow a defuse to fail", () => {
  assert.equal(estimate(5, 5, false), 50);
  assert.ok(estimate(1, 0, true) < 100);
  assert.equal(estimate(1, 0, false), 100);
  assert.equal(estimate(0, 0, false), undefined);
});
import { facingAt } from "../src/replay/motion.ts";
test("view angles follow frame order without fabricating older samples", () => {
  const frames = [
    [0, [2, 1, 2, 3], [3, 4, 5, 6]],
    [125, [3, 4, 5, 6]],
  ];
  assert.equal(facingAt({ frames }, 0, 2), undefined);
  const clip = { frames, facing: [[0, 90], [-12]] };
  assert.equal(facingAt(clip, 100, 2), 0);
  assert.equal(facingAt(clip, 140, 3), -12);
  assert.equal(facingAt(clip, 140, 2), undefined);
});
