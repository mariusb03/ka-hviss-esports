import assert from "node:assert/strict";
import test from "node:test";
import { nukeFloor, positionsAt } from "../src/replay/motion.ts";

test("playback interpolates movement and removes a player at the recorded death time", () => {
  const motion = {
    frames: [
      [0, [0, 0, 0, 10], [1, 15, 15, 5]],
      [125, [0, 50, 0, 20]],
    ],
    deaths: [{ victim: 1, seconds: 0.08 }],
  };
  assert.deepEqual(positionsAt(motion, 62.5), [
    { id: 0, at: [25, 0, 15] },
    { id: 1, at: [15, 15, 5] },
  ]);
  assert.deepEqual(positionsAt(motion, 80), [{ id: 0, at: [32, 0, 16.4] }]);
  assert.deepEqual(positionsAt(motion, 250), [{ id: 0, at: [50, 0, 20] }]);
});

test("Nuke switches floor at the calibrated lower-radar altitude", () => {
  assert.equal(nukeFloor([0, 0, -495]), "upper");
  assert.equal(nukeFloor([0, 0, -496]), "lower");
});
