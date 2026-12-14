import { test } from "node:test";
import assert from "node:assert/strict";
import { progress, groups, coverage, performance, weekStart, rate } from "../src/data/hub.ts";
import { players } from "../src/data/players.ts";
const team = players
  .slice(0, 5)
  .map((p) => ({ name: p.name, steam64_id: p.steamId, initial_team_number: 3, mvps: 2 }));
const g = { id: "current", previousIds: ["old"], teamScore: [13, 11], stats: team };
test("desk joins old replay and new clip keys once", () => {
  const result = coverage(
    g,
    (k) => k === "old",
    (k) => (k === "current" ? 2 : 0),
    () => false,
  );
  assert.equal(result.replay, "old");
  assert.equal(result.count, 2);
});
test("no cross-side chemistry or wins inferred from absent scores", () => {
  assert.equal(groups([g], 2).length, 10);
  assert.equal(groups([g], 5).length, 1);
  const mixed = { ...g, stats: [...team.slice(1), { ...team[0], initial_team_number: 2 }] };
  assert.equal(groups([mixed], 5).length, 0);
  assert.equal(groups([mixed], 2).length, 6);
  assert.equal(rate([{ ...g, teamScore: undefined }, g]), "100% · 1");
});
test("archive XP is deterministic and UTC week rolls over Monday", () => {
  assert.equal(progress([g], team[0].steam64_id).xp, 24);
  assert.equal(progress([g], players[6].steamId).xp, 0);
  assert.equal(weekStart(new Date("2026-12-13T23:59Z")), "2026-12-07T00:00:00.000Z");
  assert.equal(weekStart(new Date("2026-12-14T00:00Z")), "2026-12-14T00:00:00.000Z");
});
test("performance uses a single demo even across aliases", () => {
  const demo = [
    {
      name: team[0].name,
      initialSide: "CT",
      openingWins: 1,
      openingLosses: 0,
      clutchWins: 1,
      swings: [3],
      sides: { CT: [2, 4], T: [0, 1] },
    },
  ];
  const p = performance([g], team[0].steam64_id, { old: demo, current: demo });
  assert.equal(p.demos.length, 1);
  assert.equal(p.swings[0].round, 3);
  assert.deepEqual(p.ct, [2, 4]);
  assert.equal(p.avg, undefined);
});
