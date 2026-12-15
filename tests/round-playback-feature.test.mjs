import assert from "node:assert/strict";
import test from "node:test";
import {
  initialPlayback,
  isPlaying,
  playbackTransition,
  shouldChainRound,
} from "../src/features/replay/playback-state.ts";
import {
  aliveSides,
  effectiveFloor,
  effectiveFollow,
  followedPlayerName,
  loadoutGap,
  mapSnapshot,
  resolveFollow,
  roundPressure,
  timelineNeighbors,
} from "../src/features/replay/round-selectors.ts";
import { players } from "../shared/players.ts";

const step = (state, type, fields = {}) => playbackTransition(state, { type, ...fields });

test("published, highlighted and chained rounds open at the same positions and autoplay states", () => {
  assert.deepEqual(initialPlayback(5000), { ms: 0, playing: false, countdown: 0, clipEnd: undefined });
  assert.equal(initialPlayback(5000, undefined, 6000).ms, 5000);
  assert.equal(initialPlayback(5000, undefined, 1250).playing, false);
  assert.equal(initialPlayback(5000, undefined, 0, true).playing, true);
  assert.deepEqual(initialPlayback(5000, { startMs: 0, endMs: 2700 }, 1400), {
    ms: 0,
    playing: true,
    countdown: 0,
    clipEnd: 2700,
  });
});

test("animation advances by elapsed time and speed, clamps at boundaries, and ignores stale paused ticks", () => {
  const open = initialPlayback(5000, undefined, 1000, true);
  for (const [speed, elapsed] of [
    [0.5, 100],
    [1, 200],
    [2, 400],
  ]) {
    assert.equal(step(open, "tick", { elapsed: 200, speed, stopAt: 5000 }).ms, 1000 + elapsed);
  }
  const clip = initialPlayback(5000, { startMs: 1600, endMs: 2000 });
  const ended = step(clip, "tick", { elapsed: 500, speed: 1, stopAt: 2000 });
  assert.equal(ended.ms, 2000);
  assert.equal(isPlaying(ended, 5000), false);
  assert.equal(step(ended, "tick", { elapsed: 500, speed: 1, stopAt: 2000 }), ended);
  const paused = step(clip, "pause");
  assert.equal(step(paused, "tick", { elapsed: 500, speed: 1, stopAt: 2000 }), paused);
  assert.equal(step(open, "tick", { elapsed: 5000, speed: 1, stopAt: 5000 }).ms, 5000);
});

test("toggle restarts a finished round, resumes after a clip and keeps seek and jump semantics distinct", () => {
  const clip = initialPlayback(5000, { startMs: 1000, endMs: 1500 });
  const paused = step(clip, "toggle", { end: 5000 });
  assert.equal(paused.playing, false);
  assert.equal(paused.clipEnd, 1500);
  assert.deepEqual(step(paused, "toggle", { end: 5000 }), { ...clip, clipEnd: undefined });
  assert.deepEqual(step({ ...clip, ms: 5000 }, "toggle", { end: 5000 }), { ...clip, ms: 0, clipEnd: undefined });
  assert.deepEqual(step({ ...clip, ms: 1500 }, "toggle", { end: 5000 }), {
    ...clip,
    ms: 1500,
    clipEnd: undefined,
  });
  assert.deepEqual(step(clip, "seek", { ms: 8000, end: 5000 }), { ms: 5000, playing: false, countdown: 0 });
  assert.deepEqual(step(clip, "jump", { offset: -5000, end: 5000 }), { ...clip, ms: 0 });
  assert.deepEqual(step(clip, "jump", { offset: 5000, end: 5000 }), { ...clip, ms: 5000 });
});

test("the three-count starts playback only on the last tick and cancellation prevents late starts", () => {
  const ready = step(initialPlayback(5000), "toggle-countdown");
  assert.equal(ready.countdown, 3);
  const two = step(ready, "countdown-tick");
  const one = step(two, "countdown-tick");
  assert.deepEqual([two.countdown, one.countdown, one.playing], [2, 1, false]);
  assert.deepEqual(step(one, "countdown-tick"), { ...one, countdown: 0, playing: true });
  for (const cancelled of [
    step(one, "toggle-countdown"),
    step(one, "pause", { cancelCountdown: true }),
    step(one, "seek", { ms: 100, end: 5000 }),
    step(one, "jump", { offset: 100, end: 5000 }),
  ])
    assert.equal(step(cancelled, "countdown-tick"), cancelled);
  assert.equal(step(one, "pause").countdown, 1);
});

test("round chaining requires a full completed playing round and the chain preference", () => {
  const end = 5000;
  const state = initialPlayback(end, undefined, 0, true);
  assert.equal(shouldChainRound(state, end, true, false), false);
  const finished = { ...state, ms: end };
  assert.equal(shouldChainRound(finished, end, true, false), true);
  assert.equal(shouldChainRound(finished, end, false, false), false);
  assert.equal(shouldChainRound(finished, end, true, true), false);
  assert.equal(shouldChainRound({ ...finished, playing: false }, end, true, false), false);
});

test("timeline navigation skips events exactly at the cursor and preserves adjacent ordering", () => {
  const timeline = [{ ms: 100 }, { ms: 200 }, { ms: 200 }, { ms: 300 }];
  assert.deepEqual(timelineNeighbors(timeline, 200), { previousEvent: timeline[0], nextEvent: timeline[3] });
  assert.deepEqual(timelineNeighbors(timeline, 50), { previousEvent: undefined, nextEvent: timeline[0] });
  assert.deepEqual(timelineNeighbors(timeline, 350), { previousEvent: timeline[3], nextEvent: undefined });
});

test("follow is restored by unique normalized name and director respects its event window and zero index", () => {
  const combatants = [{ name: "  Ａlex " }, { name: "B" }, { name: "b " }, { name: "" }];
  assert.equal(resolveFollow(combatants, "alex"), 0);
  assert.equal(resolveFollow(combatants, "b"), null);
  assert.equal(resolveFollow(combatants, undefined), null);
  assert.equal(followedPlayerName(combatants, 0), "alex");
  for (const id of [1, 3, null]) assert.equal(followedPlayerName(combatants, id), undefined);

  const motion = {
    deaths: [
      { seconds: 4, attacker: 0, victim: 1 },
      { seconds: 10, victim: 2 },
    ],
  };
  assert.equal(effectiveFollow(motion, 700, true, 1), null);
  assert.equal(effectiveFollow(motion, 701, true, 1), 0);
  assert.equal(effectiveFollow(motion, 4650, true, 1), null);
  assert.equal(effectiveFollow(motion, 9000, true, 1), 2);
  assert.equal(effectiveFollow(motion, 9000, false, 1), 1);
});

test("Nuke auto-floor, radar snapshots and forecast preserve floors, rounding and unknowns", () => {
  assert.equal(effectiveFloor(true, false, null, "both"), "both");
  assert.equal(effectiveFloor(false, true, 0, "both", [0, 0, -496]), "both");
  assert.equal(effectiveFloor(true, true, 0, "both", [0, 0, -496]), "lower");
  assert.equal(effectiveFloor(true, false, 0, "follow", [0, 0, -495]), "upper");
  assert.equal(effectiveFloor(true, false, 0, "follow"), "upper");

  const motion = {
    players: [
      { name: players[0].name, side: "CT" },
      { name: players[1].name, side: "T" },
      { name: "Guest", side: "T" },
    ],
    frames: [
      [0, [0, 0, 0, 0], [1, 12.7, -30.1, -510]],
      [1000, [0, 0, 0, 0]],
    ],
    deaths: [{ attacker: 0, victim: 1, seconds: 1 }],
    bomb: { ms: 1000, at: [0, 0, 0] },
  };
  const visible = [
    { id: 0, at: [0, 0, 0] },
    { id: 1, at: [12.7, -30.1, -510] },
    { id: 2, at: [2, -4, -510] },
  ];
  const radar = { scale: 1, posX: 0, posY: 0 };
  assert.deepEqual(aliveSides(motion, visible), { ct: 1, t: 2 });
  assert.deepEqual(mapSnapshot(motion, visible, radar, true, "both"), [[0, 0, 0, players[0].steamId]]);
  assert.deepEqual(mapSnapshot(motion, visible, radar, true, "lower"), [[13, 30, 0, players[1].steamId]]);
  assert.deepEqual(mapSnapshot(motion, visible, undefined, true, "lower"), []);
  assert.deepEqual(mapSnapshot(motion, [{ id: 0, at: [1025, 0, 0] }], radar, false, "both"), []);
  assert.deepEqual(roundPressure(motion, 2000, 0), [
    { t: 0, y: 50 },
    { t: 1000, y: 57 },
    { t: 1000, y: 57 },
    { t: 2000, y: 57 },
  ]);
  assert.deepEqual(roundPressure({ players: [], frames: [[0]], deaths: [] }, 0, 0), [
    { t: 0, y: 50 },
    { t: 0, y: 50 },
  ]);
  assert.equal(loadoutGap(undefined), 0);
  const gear = Array.from({ length: 10 }, (_, i) => ({ side: i < 5 ? "CT" : "T", loadout: Array(i < 5 ? 7 : 3) }));
  assert.equal(loadoutGap(gear), 3);
  assert.equal(loadoutGap(gear.with(0, { side: "CT" })), 0);
});
