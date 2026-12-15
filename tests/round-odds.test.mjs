import test from "node:test";
import assert from "node:assert/strict";
import { roundOdds } from "../src/features/matches/probability.ts";
const rounds = (s) => Array.from(s, (c, i) => ({ number: i + 1, winner: c === "W" ? "main" : "opponent" }));
test("opening forecast, score and counterfactual depend only on prior results", () => {
  const a = roundOdds(rounds("WWL"), 61),
    b = roundOdds(rounds("WLW"), 61);
  assert.equal(a[0].before, 61);
  assert.deepEqual(a[0], b[0]);
  assert.equal(a[1].alternate, b[1].after);
  assert.ok(a[1].after > a[0].after);
  assert.ok(a[2].change < 0);
  assert.equal(a[2].after, b[2].after);
});
test("match point, overtime, draws and repeated overtime", () => {
  const tied = "WL".repeat(12);
  assert.equal(roundOdds(rounds(tied), 50).at(-1).after, 50);
  for (const [s, result] of [
    ["W".repeat(13), 100],
    ["L".repeat(13), 0],
    [tied + "WWWW", 100],
    [tied + "WLWLWLLLLL", 0],
  ]) {
    const p = roundOdds(rounds(s), 50).at(-1);
    assert.equal(p.after, result);
    assert.ok(p.finished);
  }
});
test("ignore gaps, conflicting scores, missing winners and rounds after victory", () => {
  assert.equal(roundOdds([{ number: 1 }], 50), null);
  assert.equal(roundOdds([{ number: 2, winner: "main" }], 50), null);
  assert.equal(roundOdds(rounds("WL"), 50, 2, 0), null);
  assert.equal(roundOdds(rounds("W".repeat(14)), 50), null);
});
