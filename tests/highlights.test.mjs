import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { findHighlights, findRecordingHighlights, findReverseHighlights } from "../src/replay/highlights.ts";
import { clipMatchesKind, highlightClipKey, highlightTitle, highlightVideoPath, isReverseClip, newReverseKinds } from "../src/replay/video-format.ts";
import { captureMatchEvents } from "../src/replay/match-events.ts";
import { trackWhiffs } from "../src/replay/whiffs.ts";
import { captureHighlightEvidence } from "../src/replay/highlight-evidence.ts";

const duel = (seconds, id, weapon = "ak47") => ({
  seconds, weapon,
  attacker: { id, name: "Same username", side: "T" },
  victim: { id: "opponent", name: "Opponent", side: "CT" },
});

test("highlights group quick kills by player and split a later streak", () => {
  const [first, second] = findHighlights([{ number: 4, duels: [
    duel(2, "a"), duel(4, "b"), duel(6, "a", "glock"), duel(10, "a"),
    duel(38, "a"), duel(42, "a"),
  ] }]);
  assert.equal(first.round, 4);
  assert.equal(first.kills, 3);
  assert.equal(first.startMs, 0);
  assert.equal(first.endMs, 12800);
  assert.deepEqual(first.weapons, ["ak47", "glock"]);
  assert.equal(second.kills, 2);
  assert.equal(second.startMs, 34500);
});

test("an isolated opening kill is still reviewable when there are no multikills", () => {
  const clips = findHighlights([{ number: 1, duels: [duel(12, "a"), duel(20, "b")] }]);
  assert.equal(clips.length, 1);
  assert.equal(clips[0].kills, 1);
  assert.equal(clips[0].startMs, 8500);
});

test("a first-person candidate only comes from an eligible player", () => {
  const [clip] = findRecordingHighlights([{ number: 2, duels: [
    duel(1, "opponent"), duel(2, "opponent"), duel(3, "opponent"), duel(4, "roster"), duel(6, "roster"),
  ] }], new Set(["roster"]));
  assert.equal(clip.attackerId, "roster");
  assert.equal(clip.kills, 2);
  assert.equal(clip.momentMs, 4000);
});

test("all distinct qualifying plays are recorded, including two in one round", () => {
  const tap = { ...duel(4, "a"), style: "one-tap" };
  const clips = findRecordingHighlights([
    { number: 1, duels: [duel(1, "a")] },
    { number: 2, duels: [duel(2, "a"), duel(5, "a"), duel(9, "a"), duel(35, "a"), duel(38, "a")] },
    { number: 3, duels: [duel(1, "a"), duel(4, "a")] },
    { number: 4, duels: [tap] },
    { number: 5, duels: [{ ...duel(7, "b", "awp"), style: "no-scope" }] },
    { number: 6, duels: [{ ...duel(8, "opponent"), style: "wallbang" }] },
  ], new Set(["a", "b"]));
  assert.deepEqual(clips.map(({ round, kills, kind }) => [round, kills, kind]),
    [[2, 3, "multikill"], [2, 2, "multikill"], [3, 2, "multikill"], [4, 1, "one-tap"], [5, 1, "no-scope"]]);
});

test("a slow ace keeps every kill and cuts the quiet gaps", () => {
  const seconds = [8, 13, 37, 44, 102];
  const duels = seconds.map((time, index) => {
    const kill = duel(time, "a");
    return { ...kill, victim: { ...kill.victim, id: `enemy-${index}` } };
  });
  const [clip, ...duplicates] = findRecordingHighlights([{ number: 8, duels }], new Set(["a"]));
  assert.equal(clip.kind, "ace");
  assert.equal(clip.kills, 5);
  assert.equal(duplicates.length, 0);
  assert.equal(clip.segments.length, 3);
  for (const time of seconds) assert.ok(clip.segments.some(({ startMs, endMs }) => startMs < time * 1000 && endMs > time * 1000));
});

test("a clutch clip retains the start, fights and result", () => {
  const duels = [duel(4, "a"), duel(42, "a"), duel(63, "a")];
  const evidence = new Map([[1, {
    tick: 64, endSeconds: 64, clutch: { player: duels[0].attacker, opponents: 3, from: 32, to: 64 },
  }]]);
  const [clip] = findRecordingHighlights([{ number: 1, duels }], new Set(["a"]), evidence);
  assert.equal(clip.kind, "clutch");
  assert.equal(clip.clutch, 3);
  assert.equal(clip.kills, 2);
  assert.equal(clip.segments[0].startMs, 28_500);
  assert.equal(clip.segments.at(-1).endMs, 65_800);
});

function clutchRound() {
  const [solo, teammate, enemy1, enemy2, enemy3] = [
    ["solo", "T"], ["teammate", "T"], ["enemy1", "CT"], ["enemy2", "CT"], ["enemy3", "CT"],
  ].map(([id, side]) => ({ id, name: id, side, isConnected: true, isAlive: true }));
  const events = new EventEmitter();
  const parser = new EventEmitter();
  Object.assign(parser, { gameEvents: events, playerControllers: [solo, teammate, enemy1, enemy2, enemy3], currentTick: 100 });
  const evidence = new Map();
  let sample = { number: 3, seconds: 0 };
  const tracker = captureHighlightEvidence(parser, player => player ?? null, evidence, () => sample);
  tracker.start(3);
  function fireEvent(event, seconds, attackerPlayer, player) {
    parser.currentTick = 100 + Math.round(seconds * 64);
    if (sample) sample.seconds = seconds;
    events.emit(event, { attackerPlayer, player, dmg_health: 18 });
  }
  return {
    solo, teammate, enemy1, enemy2, enemy3, evidence,
    kill: (...args) => fireEvent("player_death", ...args),
    hurt: (...args) => fireEvent("player_hurt", ...args),
    end(seconds, winner) {
      parser.currentTick = 100 + Math.round(seconds * 64);
      tracker.finish(3, winner, seconds);
      sample = undefined;
    },
  };
}

test("a failed 1v3 includes the setup, both kills, an early exchange and the final death after round_end", () => {
  const { solo, teammate, enemy1, enemy2, enemy3, kill, hurt, end, evidence } = clutchRound();
  kill(8, enemy1, teammate);
  kill(21, solo, enemy1);
  kill(26, solo, enemy2);
  hurt(47, solo, enemy3);
  end(60, 3);
  kill(60, enemy3, solo);
  const [clip, ...others] = findReverseHighlights(new Set([solo.id]), evidence);
  assert.equal(others.length, 0);
  assert.equal(highlightTitle(clip), "Failed 1v3 clutch · 2 kills");
  assert.ok(isReverseClip(clip));
  assert.ok(clipMatchesKind(clip, "failed-clutch"));
  assert.equal(clipMatchesKind(clip, "clutch"), false);
  assert.deepEqual([clip.kills, clip.clutch, clip.startMs, clip.momentMs, clip.endMs], [2, 3, 4500, 60000, 61800]);
  for (const when of [8000, 21000, 26000, 47000, 60000]) {
    assert.ok(clip.segments.some(({ startMs, endMs }) => startMs <= when && when <= endMs));
  }
  for (const quiet of [14000, 37000, 53000]) {
    assert.equal(clip.segments.some(({ startMs, endMs }) => startMs <= quiet && quiet <= endMs), false);
  }
});

test("a lopsided loss, a win after dying, and a post-round frag are not failed clutches", () => {
  for (const outcome of ["two enemies remain", "team wins", "post-round"]) {
    const { solo, teammate, enemy1, enemy2, enemy3, kill, end, evidence } = clutchRound();
    kill(8, enemy1, teammate);
    kill(14, solo, enemy1);
    if (outcome !== "two enemies remain") kill(19, solo, enemy2);
    if (outcome === "post-round") {
      end(20, 3);
      kill(23, enemy3, solo);
    } else {
      kill(20, enemy3, solo);
      end(20, outcome === "team wins" ? 2 : 3);
    }
    assert.deepEqual(findReverseHighlights(new Set([solo.id]), evidence), [], outcome);
  }
  assert.deepEqual(newReverseKinds(), ["whiff", "failed-clutch"]);
  assert.deepEqual(newReverseKinds(2), ["failed-clutch"]);
  assert.deepEqual(newReverseKinds(3), []);
});

test("modern assets distinguish two plays at the same time and preserve v2 paths", () => {
  const clip = { round: 4, momentMs: 1600, name: "Nupix", kills: 1 };
  assert.equal(highlightVideoPath("match", clip, 2), "highlight-videos/match/v2/round-4.mp4");
  assert.equal(highlightClipKey(clip), "4-1600");
  assert.equal(highlightVideoPath("match", { ...clip, sequence: 2 }), "highlight-videos/match/v3/round-4-1600-2.mp4");
});

test("the type selector handles legacy multikills, clutch aces, and reverse clips", () => {
  assert.ok(clipMatchesKind({ kills: 3 }, "multikill"));
  assert.ok(clipMatchesKind({ kind: "ace", clutch: 3 }, "clutch"));
  assert.ok(clipMatchesKind({ kind: "ace", clutch: 3 }, "ace"));
  assert.ok(isReverseClip({ kind: "team-flash" }));
  assert.equal(highlightTitle({ kind: "team-flash", affected: 2 }), "Flashed 2 teammates");
});

test("demo evidence counts teamplay and selects roster mishaps without mixing helpful flashes", () => {
  const [a, b, c, d, enemy] = [
    ["a", "T"], ["b", "T"], ["c", "T"], ["d", "T"], ["enemy", "CT"],
  ].map(([id, side]) => ({ id, name: id, side, isConnected: true }));
  const events = new EventEmitter();
  const reader = { gameEvents: events, playerControllers: [a,b,c,d,enemy] };
  let time;
  const match = captureMatchEvents(reader, player => player ?? null, () => time, true);
  const emit = (seconds, event, payload) => {
    time = { number: 1, seconds };
    events.emit(event, payload);
  };
  const flash = (seconds, attackerPlayer, player, entityid, blind_duration = 2) =>
    emit(seconds, "player_blind", { attackerPlayer, player, entityid, blind_duration });
  match.start(1);
  flash(9, a, b, 10);
  flash(9, a, c, 10);
  flash(9, a, enemy, 10);
  flash(12, a, b, 10);
  flash(12, a, c, 10);
  flash(12, a, a, 10);
  flash(15, a, b, 10);
  flash(15, a, c, 10);
  emit(18, "player_hurt", { attackerPlayer: a, player: b, dmg_health: 22 });
  emit(18, "player_death", { attackerPlayer: a, player: b, weapon: "hegrenade" });
  emit(21, "player_falldamage", { player: c });
  emit(21, "player_death", { player: c, weapon: "world" });
  emit(23, "player_death", { attackerPlayer: enemy, player: a, weapon: "knife" });
  emit(24, "player_death", { attackerPlayer: d, player: d, weapon: "hegrenade" });
  const stats = match.summarize(new Map([["a", "Roster alias"]]));
  assert.deepEqual(stats[0], {
    name: "Roster alias", initialSide: "T", teamKills: 1, teamDamage: 22,
    teamFlashes: 6, selfFlashes: 1, selfEliminations: 0, fallDeaths: 0,
  });
  assert.equal(stats.find(player => player.name === "c").fallDeaths, 1);
  assert.equal(stats.find(player => player.name === "d").selfEliminations, 1);
  const clips = findReverseHighlights(new Set(["a"]), new Map([[1, { tick: 100, endSeconds: 24, reverse: match.reverseMoments(1) }]]));
  assert.deepEqual(clips.map(clip => [clip.momentMs, clip.kind, clip.affected]), [
    [12_000, "team-flash", 2], [15_000, "team-flash", 2], [18_000, "teamkill", undefined], [23_000, "knifed", undefined],
  ]);
  match.start(1);
  assert.equal(match.summarize()[0].teamKills, 0);
  assert.deepEqual(match.reverseMoments(1), []);
});

test("a nearly empty magazine into a lost duel records the entire spray and counts bullets, not impact events", () => {
  const shooter = { id: "roster", name: "Roster", side: "T", isConnected: true, position: { x: 0, y: 0, z: 0 }, eyeAngles: { yaw: 0 } };
  const killer = { id: "enemy", name: "Enemy", side: "CT", isConnected: true, position: { x: 300, y: 0, z: 0 } };
  const other = { id: "other", name: "Other", side: "CT" };
  const events = new EventEmitter();
  let seconds;
  const match = captureMatchEvents({ gameEvents: events, playerControllers: [shooter, killer] },
    player => player ?? null, () => ({ number: 7, seconds }), true);
  match.start(7);
  for (let i = 0; i < 29; i++) {
    seconds = 30 + i * 0.115;
    if (i === 8) for (const player of [killer, other]) events.emit("player_hurt", {
      attackerPlayer: shooter, player, weapon: "ak47", dmg_health: 11,
    });
    events.emit("weapon_fire", { player: shooter, weapon: "weapon_ak47" });
  }
  seconds += 0.2;
  events.emit("weapon_fire_on_empty", { player: shooter });
  seconds += 0.4;
  events.emit("player_death", { attackerPlayer: killer, player: shooter, weapon: "m4a1" });
  const [clip, ...otherClips] = findReverseHighlights(new Set([shooter.id]), new Map([[7, {
    tick: 100, reverse: match.reverseMoments(7),
  }]]));
  assert.equal(otherClips.length, 0);
  assert.equal(clip.kind, "whiff");
  assert.deepEqual(clip.whiff, { shots: 29, hits: 1 });
  assert.equal(clip.startMs, 28_600);
  assert.ok(clip.endMs > seconds * 1000);
  assert.equal(highlightTitle(clip), "Big whiff · 1/29 shots hit");
  assert.ok(isReverseClip(clip));
});

test("big whiffs skip broken sprays, deaths after the fight, off-target spam, and damaging sprays", () => {
  const shooter = { id: "roster", side: "T" };
  const killer = { id: "enemy", side: "CT" };
  const tracker = trackWhiffs();
  const target = { x: 300, y: 0, z: 0 };
  const spray = (start, shots, yaw = 0, weapon = "ak47") => {
    for (let n = 0; n < shots; n++) tracker.fire(shooter.id, weapon,
      { seconds: start + n * 0.1, position: { x: 0, y: 0, z: 0 }, yaw });
  };
  spray(1, 20, 180);
  assert.equal(tracker.finish(shooter, killer, 3, target), undefined);
  spray(1, 20);
  tracker.hurt(shooter.id, killer, "ak47", 1.5, 47);
  assert.equal(tracker.finish(shooter, killer, 3, target), undefined);
  spray(1, 20);
  assert.equal(tracker.finish(shooter, killer, 5, target), undefined);
  spray(1, 10);
  tracker.interrupt(shooter.id);
  spray(2, 10);
  assert.equal(tracker.finish(shooter, killer, 3, target), undefined);
  spray(1, 10);
  spray(2, 12, 0, "m4a1_silencer");
  assert.equal(tracker.finish(shooter, killer, 3.2, target), undefined);
  spray(1, 20);
  tracker.interrupt(shooter.id);
  assert.deepEqual(tracker.finish(shooter, killer, 3.2, target)?.stats, { shots: 20, hits: 0 });
});
