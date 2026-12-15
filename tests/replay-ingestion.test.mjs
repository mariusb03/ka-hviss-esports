import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { DemoReader } from "cs2parser/browser";
import { parseReplay } from "../src/replay/parse.ts";
import { motionVersion } from "../src/replay/review.ts";
import { captureUtility } from "../src/replay/utility.ts";

const file = new Blob(["local demo fixture"]);

test("replay ingestion rejects invalid headers, truncated streams and demos without competitive rounds", async (t) => {
  let header = null;
  let status = "incomplete";
  t.mock.method(DemoReader, "parseHeaderAsync", async () => header);
  const parse = t.mock.method(DemoReader.prototype, "parseDemo", async () => ({ status }));
  const read = () => parseReplay(file, () => {});
  await assert.rejects(read(), /extracted CS2/);
  assert.equal(parse.mock.callCount(), 0);
  header = { demo_file_stamp: "PBDEMS2" };
  await assert.rejects(read(), /replay is incomplete/);
  status = "complete";
  await assert.rejects(read(), /No live competitive rounds/);
});

test("recorded events retain only the restarted round and align motion, health and final-tick deaths", async (t) => {
  t.mock.method(DemoReader, "parseHeaderAsync", async () => ({ demo_file_stamp: "PBDEMS2", map_name: "de_nuke" }));
  // Stub only the demo stream and the reader's world state. Use the real event listeners and aggregators.
  t.mock.method(DemoReader.prototype, "parseDemo", async function () {
    const first = {
      steamId: "a",
      name: "First",
      teamNumber: 2,
      isAlive: true,
      isConnected: true,
      position: { x: 1.2, y: 2, z: 3 },
      health: 100,
      eyeAngles: { yaw: 42.3 },
    };
    const second = {
      ...first,
      steamId: "b",
      name: "Second",
      teamNumber: 3,
      position: { x: 4, y: 5, z: 6 },
      eyeAngles: null,
    };
    const rules = { roundsPlayed: 0, isWarmup: true };
    Object.defineProperties(this, {
      gameRules: { value: rules },
      teams: {
        value: [
          { teamNumber: 2, score: 0 },
          { teamNumber: 3, score: 0 },
        ],
      },
      currentTime: { value: 1, writable: true },
      currentTick: { value: 10, writable: true },
      playerControllers: { value: [first, second, { ...first, isConnected: false }, { ...first, teamNumber: 1 }] },
    });
    const start = () => this.gameEvents.emit("round_freeze_end", {});
    start();
    rules.isWarmup = false;
    start();
    this.gameEvents.emit("smokegrenade_detonate", { entityid: 7, x: 0, y: 0, z: 0 });
    this.emit("tickend");
    this.gameEvents.emit("round_prestart", {});
    this.currentTime = 2;
    start();
    this.emit("tickend");
    this.currentTime = 2.0625;
    this.emit("tickend");
    this.currentTime = 2.125;
    second.health = 75;
    this.emit("tickend");
    this.gameEvents.emit("smokegrenade_detonate", { entityid: 8, x: 9.5, y: 0, z: 2 });
    this.currentTime = 3;
    this.gameEvents.emit("smokegrenade_expired", { entityid: 8 });
    this.gameEvents.emit("round_end", { winner: 2 });
    second.position = undefined;
    const event = { attackerPlayer: first, player: second, weapon: "fixture" };
    this.gameEvents.emit("player_death", event);
    this.currentTick++;
    this.gameEvents.emit("player_death", event);
    this.emit("progress", file.size);
    this.emit("progress", file.size);
    return { status: "complete" };
  });
  const progress = [];
  const review = await parseReplay(file, (p) => progress.push(p), undefined, new Map([["a", "Roster name"]]));
  assert.deepEqual(progress, [99]);
  assert.equal(review.motionVersion, motionVersion);
  assert.equal(review.map, "de_nuke");
  assert.deepEqual(
    review.rounds.map((r) => r.number),
    [1],
  );
  const [{ motion, duels, economy }] = review.rounds;
  assert.equal(economy.winner, "T");
  assert.equal(duels.length, 1);
  assert.deepEqual(
    review.matchStats.map((p) => p.name),
    ["Roster name", "Second"],
  );
  assert.deepEqual(motion.frames, [
    [0, [0, 1, 2, 3], [1, 4, 5, 6]],
    [125, [0, 1, 2, 3], [1, 4, 5, 6]],
  ]);
  assert.deepEqual(motion.health, [
    [0, 0, 100],
    [0, 1, 100],
    [125, 1, 75],
  ]);
  assert.deepEqual(motion.facing, [
    [42, null],
    [42, null],
  ]);
  assert.deepEqual(motion.utility, [{ kind: "smoke", at: [10, 0, 2], ms: 125, end: 1000 }]);
  assert.deepEqual(motion.deaths, [{ seconds: 1, victim: 1, attacker: 0, weapon: "fixture", at: [4, 5, 6] }]);
});

test("replay event tracks discard invalid coordinates, deduplicate samples and reset between rounds", () => {
  const gameEvents = new EventEmitter();
  let round;
  const parser = { gameEvents, findEntities: () => [] };
  const tracker = captureUtility(parser, () => round);
  const plant = { player: { position: { x: 1.2, y: 4.9, z: 0 } } };
  gameEvents.emit("bomb_planted", plant);
  round = { ms: 100, motion: {} };
  gameEvents.emit("bomb_planted", { player: { position: { x: NaN, y: 0, z: 0 } } });
  assert.equal(round.motion.bomb, undefined);
  gameEvents.emit("bomb_planted", plant);
  const event = { entityid: 7, projectileId: "shared", weapon: "smokegrenade" };
  gameEvents.emit("grenade_thrown", event);
  gameEvents.emit("grenade_thrown", event);
  parser.getEntity = () => undefined;
  tracker.sample(100);
  assert.deepEqual(round.motion.projectiles, [{ kind: "smoke", points: [] }]);
  round.ms = 900;
  gameEvents.emit("bomb_defused");
  assert.deepEqual(round.motion.bomb, {
    ms: 100,
    at: [1, 5, 0],
    site: undefined,
    result: { ms: 900, kind: "defused" },
  });
  tracker.reset();
  round = { ms: 0, motion: {} };
  parser.getEntity = () => assert.fail("stale entity from previous round");
  tracker.sample(0);
  gameEvents.emit("grenade_thrown", event);
  gameEvents.emit("grenade_deleted", event);
  tracker.sample(125);
  assert.deepEqual(round.motion.projectiles, [{ kind: "smoke", points: [] }]);
});
