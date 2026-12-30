import test from "node:test";
import assert from "node:assert/strict";
import { breakdown } from "../src/features/replay/breakdown.ts";
const motion = { frames: [], players: [], deaths: [] };
const ct = { side: "CT", name: "A" },
  t = { side: "T", name: "B" };
const duel = { attacker: ct, victim: t, weapon: "usp_silencer", seconds: 4.125 };
test("round story interleaves the objective with enemy kills, including instant trades", () => {
  const result = breakdown(
    {
      number: 5,
      duels: [{ ...duel, weapon: "world" }, duel, { ...duel, seconds: 10, delay: 0 }],
      economy: { players: [], winner: "CT" },
    },
    { ...motion, bomb: { ms: 5000, site: "B", at: [1, 2, 3], result: { ms: 20000, kind: "defused" } } },
  );
  assert.deepEqual(
    result.moments.map((m) => m.ms),
    [4125, 5000, 10000, 20000],
  );
  assert.equal(result.trades, 1);
  assert.equal(result.opening, duel);
  assert.equal(result.spotlight.label, "Bomb defused · B");
});
test("missing spend stays unknown, zero stays zero and empty rounds invent no winner or moment", () => {
  const result = breakdown(
    { number: 1, duels: [], economy: { players: [{ ...ct, spent: 0 }, { ...t, spent: 100 }, t] } },
    motion,
  );
  assert.deepEqual(result.spend, { CT: 0, T: undefined });
  assert.equal(result.winner, undefined);
  assert.equal(result.spotlight, undefined);
  assert.deepEqual(result.moments, []);
});
