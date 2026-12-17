import assert from "node:assert/strict";
import test from "node:test";
import { frameAt, lowerRadar, roundDuration, roundEvents } from "../src/replay/playback.ts";

const motion = {
  players: [{ name: "A" }, { name: "B" }],
  frames: [
    [0, [0, 0, 0, 0], [1, 0, 0, -510]],
    [2000, [0, 0, 0, -550]],
  ],
  deaths: [{ attacker: 0, victim: 1, seconds: 1.25, at: [10, 10, -510] }],
  utility: [{ kind: "smoke", ms: 500, end: 1600, at: [50, 20, -500] }],
  bomb: { ms: 1400, at: [50, 30, -510], result: { kind: "defused", ms: 4200 } },
};
test("event times, utility expiry, deaths and the objective share a single playback clock", () => {
  assert.equal(roundDuration(motion), 4200);
  assert.deepEqual(
    roundEvents(motion).map((e) => e.ms),
    [500, 1250, 1400, 4200],
  );
  const frame = frameAt(motion, 1250, 1, true);
  assert.equal(frame.utility.length, 1);
  assert.equal(frame.alive.size, 1);
  assert.deepEqual(frame.followedPosition, [10, 10, -510]);
  assert.equal(frameAt(motion, 1600, null, false).utility.length, 0);
  assert.equal(frameAt(motion, 4200, null, false).result, "defused");
});
test("lower radar fits downstairs utility outside the player bounds", () => {
  const bounds = { scale: 1, posX: 0, posY: 0 };
  const view = lowerRadar({ ...motion, projectiles: [{ points: [[1000, 990, -990, -550]] }] }, bounds);
  const [x, y, w, h] = view.split(" ").map(Number);
  assert.ok(x + w > 990 && y + h > 990);
});

test("sampled damage needs a prior health reading and a playable time", () => {
  const events = roundEvents({
    ...motion,
    health: [
      [0, 0, 85],
      [100, 0, 85],
      [250, 0, 64],
      [501, 1, 10],
      [3000, 0, 5],
    ],
  });
  const damage = events.filter((e) => e.kind === "damage");
  assert.equal(damage.length, 1);
  assert.equal(damage[0].label, "A −21 HP");
  assert.equal(damage[0].ms, 250);
  assert.deepEqual(damage[0].at, [0, 0, -68.75]);
});
