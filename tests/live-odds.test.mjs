import test from "node:test";
import assert from "node:assert/strict";
import { liveOdds } from "../src/features/replay/live-odds.ts";
import { roundContext } from "../src/features/matches/probability.ts";
const players = Array.from({ length: 10 }, (_, i) => ({ name: String(i), side: i < 5 ? "CT" : "T" }));
const motion = {
  players,
  frames: [[0], [55000]],
  deaths: [
    { seconds: 3.0025, victim: 0 },
    { seconds: 4, victim: 1 },
  ],
  bomb: { ms: 10000, result: { ms: 45000, kind: "defused" } },
};
const economy = {
  players: players.map((p) => ({
    ...p,
    openingCash: 5000,
    cashAtLive: 1000,
    loadout: [{ name: "ak47", count: 1 }],
  })),
  winner: "CT",
};
test("replay changes odds at recorded events and resolves on defuse, never using a future result", () => {
  const ctx = roundContext([{ side: "CT", number: 1 }], 1, 60);
  const a = liveOdds(motion, economy, ctx).points;
  assert.equal(a[0].match, 60);
  assert.equal(a[1].ms, 3003);
  assert.ok(a[1].round < a[0].round);
  assert.ok(a[2].match < a[1].match);
  assert.ok(a[3].round < a[2].round);
  assert.ok(a.at(-2).round < a[3].round);
  assert.equal(a.at(-1).round, 100);
  assert.equal(a.at(-1).ms, 45000);
  assert.deepEqual(
    liveOdds({ ...motion, bomb: { ms: 10000 } }, { ...economy, winner: "T" }, ctx).points.slice(0, 3),
    a.slice(0, 3),
  );
  assert.equal(liveOdds(motion, economy, { side: "T" }).points.at(-1).round, 0);
});
test("opening purchases and gear are independent signals. Missing snapshots stay neutral", () => {
  const score = (patch) =>
    liveOdds(motion, { players: economy.players.map((p) => (p.side === "T" ? { ...p, ...patch } : p)) }).points[0]
      .round;
  assert.equal(score({}), 50);
  assert.ok(score({ cashAtLive: 5000 }) > 50);
  assert.ok(score({ loadout: [{ name: "glock", count: 1 }] }) > 50);
  assert.equal(liveOdds(motion).points[0].round, 50);
  assert.equal(liveOdds({ ...motion, players: players.slice(1) }), null);
});
test("a plant keeps the round alive after the last T dies and simultaneous deaths form one event", () => {
  const deaths = players.slice(5).map((_, i) => ({ seconds: 12, victim: i + 5 }));
  const line = liveOdds({ ...motion, deaths, bomb: { ms: 10000, result: { ms: 50000, kind: "exploded" } } });
  const events = line.points.filter((p) => p.ms === 12000);
  assert.equal(events.length, 1);
  assert.ok(events[0].round < 100);
  assert.equal(line.points.at(-1).round, 0);
});
