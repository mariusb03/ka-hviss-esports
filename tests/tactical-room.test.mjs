import test from "node:test";
import assert from "node:assert/strict";
import { moments, participants, report } from "../src/features/tactical-room/evidence.ts";
import { players } from "../src/data/players.ts";
const [a, b] = players.map((p) => p.steamId);
function sample(round = 1) {
  return {
    key: "demo",
    round,
    winner: "CT",
    game: {
      map: "de_nuke",
      stats: [
        { name: "one", steam64_id: a },
        { name: "two", steam64_id: b },
      ],
    },
    motion: {
      players: [
        { name: "ONE", side: "CT" },
        { name: "two", side: "CT" },
        { name: "enemy", side: "T" },
      ],
      frames: [[12000, [0, 10, 10, 0], [1, 15, 15, -600]]],
      deaths: [
        { seconds: 1, attacker: 2, victim: 2 },
        { seconds: 14, attacker: 2, victim: 1, weapon: "ak47", at: [15, 15, -600] },
        { seconds: 15, attacker: 0, victim: 2, weapon: "usp", at: [50, 50, 0] },
      ],
      bomb: { site: round === 1 ? "B" : "A", ms: 30000, at: [10, 10, round === 1 ? -600 : 0] },
      utility: [{ ms: 3000, kind: "he", at: [0, 0, 0] }],
    },
  };
}
test("opening evidence uses the first enemy duel before applying player filters", () => {
  const s = sample();
  assert.equal(moments(s, [a], "Openings", "").length, 0);
  assert.equal(moments(s, [], "Openings", b, "CT")[0].ms, 14000);
  assert.equal(moments(s, [], "Deaths", b, "T").length, 0);
  assert.equal(moments(s, [a], "Kills", a)[0].key, "demo");
  assert.equal(moments(s, [a], "Utility", a)[0].side, undefined);
  s.motion.players.push({ ...s.motion.players[0] });
  assert.equal(participants(s, [a]).length, 0);
});
test("anchor evidence respects floors, player coverage, survival and minimum samples", () => {
  const samples = [1, 2, 3].map(sample);
  assert.equal(report(samples.slice(0, 2), []).assignments.length, 0);
  const plan = report(samples, []);
  assert.deepEqual(
    plan.assignments.map((c) => [c.site, c.id]),
    [
      ["A", a],
      ["B", b],
    ],
  );
  assert.deepEqual(plan.sites.A.CT, { wins: 2, n: 2 });
  assert.equal(report(samples, [a]).assignments.length, 1);
  samples[0].motion.deaths[1].seconds = 9;
  assert.equal(report(samples, []).assignments.length, 1);
});
test("split rosters and unknown results do not inflate team records", () => {
  const s = sample();
  s.winner = undefined;
  assert.equal(report([s], []).sides.CT.n, 0);
  s.motion.players[1].side = "T";
  assert.equal(report([s], [a]).rows.length, 0);
  assert.equal(moments(s, [a], "Plants", "").length, 0);
});
