import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { findHighlights, findRecordingHighlights, findReverseHighlights } from "../src/replay/highlights.ts";
import {
  canRecordHighlight,
  clipContextLabels,
  clipMatchesKind,
  highlightClipKey,
  highlightTitle,
  highlightVideoPath,
  isReverseClip,
  newReverseKinds,
} from "../src/replay/video-format.ts";
import { captureMatchEvents } from "../src/replay/match-events.ts";
import { trackWhiffs } from "../src/replay/whiffs.ts";
import { captureHighlightEvidence } from "../src/replay/highlight-evidence.ts";
import { lostAdvantage, ninjaStart } from "../src/replay/highlight-impact.ts";
import { bestPlayerHighlights, personalize } from "../src/replay/highlight-quality.ts";
import { recordHighlights } from "../scripts/record-highlight.mjs";

const duel = (seconds, id, weapon = "ak47") => ({
  seconds,
  weapon,
  attacker: { id, name: "Same username", side: "T" },
  victim: { id: "opponent", name: "Opponent", side: "CT" },
});

test("highlights group quick kills by player and split a later streak", () => {
  const [first, second] = findHighlights([
    {
      number: 4,
      duels: [
        duel(2, "a"),
        duel(4, "b"),
        duel(6, "a", "glock"),
        duel(10, "a"),
        { ...duel(38, "a"), headshot: true },
        { ...duel(38.5, "a"), headshot: true },
      ],
    },
  ]);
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

test("highlight context labels come from recorded opening, bomb, and trade events", () => {
  const first = { ...duel(10, "a"), headshot: true };
  const second = { ...duel(11, "a"), headshot: true, delay: 1 };
  const round = { number: 2, duels: [first, second], motion: { bomb: { ms: 7000 } } };
  const evidence = new Map([[2, { openingAlive: { T: 5, CT: 5 } }]]);
  const [clip] = findRecordingHighlights([round], new Set(["a"]), evidence);
  assert.deepEqual(clipContextLabels(clip), ["Opening kill", "After the plant", "1 trade", "2 kills in 1.0s"]);
  assert.deepEqual(clipContextLabels({ ...clip, context: undefined }), []);
});

test("a first-person candidate only comes from an eligible player", () => {
  const [clip] = findRecordingHighlights(
    [
      {
        number: 2,
        duels: [
          duel(1, "opponent"),
          duel(2, "opponent"),
          duel(3, "opponent"),
          { ...duel(4, "roster"), headshot: true },
          { ...duel(5, "roster"), headshot: true },
        ],
      },
    ],
    new Set(["roster"]),
  );
  assert.equal(clip.attackerId, "roster");
  assert.equal(clip.kills, 2);
  assert.equal(clip.momentMs, 4000);
});

test("all distinct qualifying plays are recorded, including two in one round", () => {
  const tap = { ...duel(4, "a"), style: "one-tap" };
  const clips = findRecordingHighlights(
    [
      { number: 1, duels: [duel(1, "a")] },
      {
        number: 2,
        duels: [
          duel(2, "a"),
          duel(5, "a"),
          duel(9, "a"),
          { ...duel(35, "a"), headshot: true },
          { ...duel(36, "a"), headshot: true },
        ],
      },
      { number: 3, duels: [duel(1, "a"), duel(4, "a")] },
      { number: 4, duels: [tap] },
      { number: 5, duels: [{ ...duel(7, "b", "awp"), style: "no-scope" }] },
      { number: 6, duels: [{ ...duel(8, "opponent"), style: "wallbang" }] },
    ],
    new Set(["a", "b"]),
  );
  assert.deepEqual(
    clips
      .sort((a, b) => a.round - b.round || a.momentMs - b.momentMs)
      .map(({ round, kills, kind }) => [round, kills, kind]),
    [
      [2, 3, "multikill"],
      [2, 2, "multikill"],

      [4, 1, "one-tap"],
      [5, 1, "no-scope"],
    ],
  );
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
  for (const time of seconds)
    assert.ok(clip.segments.some(({ startMs, endMs }) => startMs < time * 1000 && endMs > time * 1000));
});

test("a clutch clip retains the start, fights and result", () => {
  const duels = [duel(4, "a"), duel(42, "a"), duel(63, "a")];
  const evidence = new Map([
    [
      1,
      {
        tick: 64,
        endSeconds: 64,
        clutch: { player: duels[0].attacker, opponents: 3, from: 32, to: 64 },
      },
    ],
  ]);
  const [clip] = findRecordingHighlights([{ number: 1, duels }], new Set(["a"]), evidence);
  assert.equal(clip.kind, "clutch");
  assert.equal(clip.clutch, 3);
  assert.equal(clip.kills, 2);
  assert.equal(clip.segments[0].startMs, 28_500);
  assert.equal(clip.segments.at(-1).endMs, 65_800);
});

function clutchRound() {
  const [solo, teammate, enemy1, enemy2, enemy3] = [
    ["solo", "T"],
    ["teammate", "T"],
    ["enemy1", "CT"],
    ["enemy2", "CT"],
    ["enemy3", "CT"],
  ].map(([id, side]) => ({ id, name: id, side, isConnected: true, isAlive: true }));
  const events = new EventEmitter();
  const parser = new EventEmitter();
  Object.assign(parser, {
    gameEvents: events,
    playerControllers: [solo, teammate, enemy1, enemy2, enemy3],
    currentTick: 100,
  });
  const evidence = new Map();
  let sample = { number: 3, seconds: 0 };
  const tracker = captureHighlightEvidence(
    parser,
    (player) => player ?? null,
    evidence,
    () => sample,
  );
  tracker.start(3);
  function fireEvent(event, seconds, attackerPlayer, player, details = {}) {
    parser.currentTick = 100 + Math.round(seconds * 64);
    if (sample) sample.seconds = seconds;
    events.emit(event, { attackerPlayer, player, dmg_health: 18, ...details });
  }
  return {
    solo,
    teammate,
    enemy1,
    enemy2,
    enemy3,
    evidence,
    tracker,
    fireEvent,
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
    assert.equal(
      clip.segments.some(({ startMs, endMs }) => startMs <= quiet && quiet <= endMs),
      false,
    );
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
  assert.equal(
    highlightVideoPath("match", { ...clip, sequence: 2 }),
    "highlight-videos/match/v3/round-4-1600-2.mp4",
  );
  assert.equal(
    highlightVideoPath("match", { ...clip, assetVersion: 3 }, 2),
    "highlight-videos/match/v3/round-4-1600.mp4",
  );
});

test("an isolated lethal bullet is a one-tap, including verification after the round ends", () => {
  for (const [extraShot, damage, expected] of [
    [null, 100, "one-tap"],
    [11.9, 100, undefined],
    [12.15, 100, undefined],
    [null, 70, undefined],
  ]) {
    const { solo, enemy1, tracker, fireEvent, end } = clutchRound();
    if (extraShot && extraShot < 12) fireEvent("weapon_fire", extraShot, undefined, solo, { weapon: "ak47" });
    fireEvent("weapon_fire", 12, undefined, solo, { weapon: "weapon_ak47" });
    const frag = { ...duel(12, solo.id), attacker: solo, victim: enemy1 };
    tracker.style(3, frag, { weapon: "ak47", headshot: true, dmg_health: damage });
    end(12, 2);
    if (extraShot && extraShot > 12) fireEvent("weapon_fire", extraShot, undefined, solo, { weapon: "ak47" });
    tracker.complete();
    assert.equal(frag.style, expected);
  }
});

test("a sole CT defusing with enemies alive and a flash that sets up two kills are tactical highlights", () => {
  const { solo, teammate, enemy1, enemy2, enemy3, tracker, fireEvent, evidence } = clutchRound();
  fireEvent("grenade_thrown", 4, undefined, enemy3, { weapon: "flashbang" });
  for (const victim of [solo, teammate]) {
    fireEvent("player_blind", 5, enemy3, victim, { entityid: 12, blind_duration: 3 });
  }
  fireEvent("player_death", 5.5, enemy1, solo, { assistedflash: true, assisterPlayer: enemy3 });
  fireEvent("player_death", 6, enemy2, teammate, { assistedflash: true, assisterPlayer: enemy3 });
  tracker.complete();
  const [flash] = findRecordingHighlights([{ number: 3, duels: [] }], new Set([enemy3.id]), evidence);
  assert.deepEqual([flash.kind, flash.affected], ["flash-setup", 2]);
  assert.ok(flash.startMs <= 4000 && flash.endMs > 6000);

  const defuse = clutchRound();
  defuse.kill(10, defuse.solo, defuse.enemy1);
  defuse.kill(12, defuse.teammate, defuse.enemy2);
  defuse.fireEvent("bomb_begindefuse", 15, undefined, defuse.enemy3);
  defuse.end(20, 3);
  defuse.fireEvent("bomb_defused", 20, undefined, defuse.enemy3);
  const roster = new Set([defuse.enemy3.id]);
  const round = {
    number: 3,
    duels: [],
    motion: {
      bomb: { at: [0, 0, 0] },
      players: [defuse.solo],
      frames: [[16_000, [0, 1500, 300, 0]]],
    },
  };
  assert.deepEqual(findRecordingHighlights([round], roster, defuse.evidence), []);
  round.motion.frames = [[16_000, [0, 150, 300, 0]]];
  const [clip] = findRecordingHighlights([round], roster, defuse.evidence);
  assert.deepEqual([clip.kind, clip.kills, clip.affected, clip.context.teammates], ["ninja-defuse", 0, 2, 1]);
  assert.ok(clip.startMs < 15000 && clip.endMs > 20000);
});

test("smoke alone never qualifies, nearby living enemies qualify even with teammates", () => {
  const attempt = clutchRound();
  attempt.fireEvent("bomb_begindefuse", 15, undefined, attempt.enemy3);
  attempt.fireEvent("bomb_defused", 20, undefined, attempt.enemy3);
  const roster = new Set([attempt.enemy3.id]);
  const round = { number: 3, duels: [] };
  assert.deepEqual(findRecordingHighlights([round], roster, attempt.evidence), []);
  round.motion = {
    bomb: { at: [0, 100, 0] },
    utility: [{ kind: "smoke", at: [50, 83, 0], ms: 14000, end: 26000 }],
  };
  assert.deepEqual(findRecordingHighlights([round], roster, attempt.evidence), []);
  round.motion.players = [attempt.solo];
  round.motion.frames = [[16000, [0, 300, 100, 0]]];
  assert.equal(findRecordingHighlights([round], roster, attempt.evidence)[0].kind, "ninja-defuse");
  round.motion.deaths = [{ seconds: 14, victim: 0 }];
  assert.deepEqual(findRecordingHighlights([round], roster, attempt.evidence), []);
});

test("player rankings reward objective play, exclude mishaps and avoid overlapping records", () => {
  const base = { player: "Solo", round: 2, name: "Solo", matchId: "a", momentMs: 10_000 };
  const plays = [
    { ...base, kind: "ace", kills: 5 },
    { ...base, kind: "multikill", kills: 4, momentMs: 9000 },
    { ...base, matchId: "b", kind: "ninja-defuse", kills: 0, affected: 3 },
    { ...base, matchId: "c", kind: "clutch", kills: 3, clutch: 3 },
    { ...base, matchId: "d", kind: "whiff", kills: 0 },
    { ...base, matchId: "e", kind: "ace", kills: 5, player: "Other" },
    { ...base, matchId: "f", kind: "flash-setup", kills: 0, affected: 3 },
    { ...base, matchId: "g", kind: "wallbang", kills: 1 },
    { ...base, matchId: "h", kind: "multikill", kills: 2 },
  ];
  assert.deepEqual(
    bestPlayerHighlights(plays, "solo").map((clip) => clip.matchId),
    ["b", "c", "a", "f", "h"],
  );
});

test("the recorder preserves CS2's native HUD and kill feed while muting team voice", async (t) => {
  const temp = await mkdtemp(join(tmpdir(), "nupix-native-hud-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const finished = new Error("Capture configuration checked");
  const plan = {
    clips: [
      {
        clip: { round: 4, name: "Player" },
        steamId: "123",
        segments: [{ startTick: 100, endTick: 400 }],
      },
    ],
  };
  await assert.rejects(
    recordHighlights({
      demo: "demo.dem",
      plan,
      settings: { csdm: "csdm.exe", ffmpeg: "ffmpeg.exe" },
      temp,
      steamIdle: () => true,
      run: (_command, args) => {
        if (args[1] !== "video") return;
        const [sequence] = JSON.parse(readFileSync(args.at(-1), "utf8")).sequences;
        assert.equal(sequence.showOnlyDeathNotices, false);
        assert.equal(sequence.deathNoticesDuration, 5);
        assert.equal(sequence.recordAudio, true);
        assert.equal(sequence.playerVoicesEnabled, false);
        assert.match(sequence.cfg, /cl_drawhud_force_deathnotices 0/);
        assert.match(sequence.cfg, /tv_listen_voice_indices 0/);
        throw finished;
      },
    }),
    finished,
  );
});

test("the highlight recorder cutoff is midnight on 12 December in Oslo", () => {
  assert.equal(canRecordHighlight("2026-12-11T22:59:59.999Z"), false);
  assert.equal(canRecordHighlight("2026-12-11T23:00:00.000Z"), true);
  assert.equal(canRecordHighlight("2026-12-12T23:00:00.000Z"), true);
  assert.equal(canRecordHighlight("invalid"), false);
  assert.equal(canRecordHighlight(undefined), false);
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
    ["a", "T"],
    ["b", "T"],
    ["c", "T"],
    ["d", "T"],
    ["enemy", "CT"],
  ].map(([id, side]) => ({ id, name: id, side, isConnected: true }));
  const events = new EventEmitter();
  const reader = { gameEvents: events, playerControllers: [a, b, c, d, enemy] };
  let time;
  const match = captureMatchEvents(
    reader,
    (player) => player ?? null,
    () => time,
    true,
  );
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
  emit(16, "player_death", { attackerPlayer: enemy, player: b, weapon: "ak47" });
  emit(18, "player_hurt", { attackerPlayer: a, player: b, dmg_health: 22 });
  emit(18, "player_death", { attackerPlayer: a, player: b, weapon: "hegrenade" });
  emit(21, "player_falldamage", { player: c });
  emit(21, "player_death", { player: c, weapon: "world" });
  emit(23, "player_death", { attackerPlayer: enemy, player: a, weapon: "knife" });
  emit(24, "player_death", { attackerPlayer: d, player: d, weapon: "hegrenade" });
  const stats = match.summarize(new Map([["a", "Roster alias"]]));
  assert.deepEqual(stats[0], {
    name: "Roster alias",
    initialSide: "T",
    teamKills: 1,
    teamDamage: 22,
    damageByTeammate: [{ name: "b", damage: 22 }],
    teamFlashes: 6,
    selfFlashes: 1,
    selfEliminations: 0,
    fallDeaths: 0,
  });
  assert.equal(stats.find((player) => player.name === "c").fallDeaths, 1);
  assert.equal(stats.find((player) => player.name === "d").selfEliminations, 1);
  const clips = findReverseHighlights(
    new Set(["a"]),
    new Map([[1, { tick: 100, endSeconds: 24, reverse: match.reverseMoments(1) }]]),
  );
  assert.deepEqual(
    clips.map((clip) => [clip.momentMs, clip.kind, clip.affected]),
    [
      [15_000, "team-flash", 2],
      [18_000, "teamkill", undefined],
      [23_000, "knifed", undefined],
    ],
  );
  match.start(1);
  assert.equal(match.summarize()[0].teamKills, 0);
  assert.deepEqual(match.reverseMoments(1), []);
});

test("a nearly empty magazine into a lost duel records the entire spray and counts bullets, not impact events", () => {
  const shooter = {
    id: "roster",
    name: "Roster",
    side: "T",
    isConnected: true,
    position: { x: 0, y: 0, z: 0 },
    eyeAngles: { yaw: 0 },
  };
  const killer = { id: "enemy", name: "Enemy", side: "CT", isConnected: true, position: { x: 300, y: 0, z: 0 } };
  const other = { id: "other", name: "Other", side: "CT" };
  const events = new EventEmitter();
  let seconds;
  const match = captureMatchEvents(
    { gameEvents: events, playerControllers: [shooter, killer] },
    (player) => player ?? null,
    () => ({ number: 7, seconds }),
    true,
  );
  match.start(7);
  for (let i = 0; i < 29; i++) {
    seconds = 30 + i * 0.115;
    if (i === 8)
      for (const player of [killer, other])
        events.emit("player_hurt", {
          attackerPlayer: shooter,
          player,
          weapon: "ak47",
          dmg_health: 11,
        });
    events.emit("weapon_fire", { player: shooter, weapon: "weapon_ak47" });
  }
  seconds += 0.2;
  events.emit("weapon_fire_on_empty", { player: shooter });
  seconds += 0.4;
  events.emit("player_death", { attackerPlayer: killer, player: shooter, weapon: "m4a1" });
  const [clip, ...otherClips] = findReverseHighlights(
    new Set([shooter.id]),
    new Map([
      [
        7,
        {
          tick: 100,
          reverse: match.reverseMoments(7),
        },
      ],
    ]),
  );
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
    for (let n = 0; n < shots; n++)
      tracker.fire(shooter.id, weapon, { seconds: start + n * 0.1, position: { x: 0, y: 0, z: 0 }, yaw });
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

test("smoke and wall clips require an isolated lethal headshot and strong penetration evidence", () => {
  for (const [flags, expected] of [
    [{ thrusmoke: true }, "through-smoke"],
    [{ penetrated: 1 }, undefined],
    [{ penetrated: 2 }, "wallbang"],
    [{ thrusmoke: true, headshot: false }, undefined],
    [{ thrusmoke: true, dmg_health: 35 }, undefined],
    [{ thrusmoke: true, burst: true }, undefined],
  ]) {
    const { solo, enemy1, tracker, fireEvent } = clutchRound();
    const frag = { ...duel(12, solo.id), attacker: solo, victim: enemy1 };
    fireEvent("weapon_fire", 12, undefined, solo, { weapon: "ak47" });
    tracker.style(3, frag, { weapon: "ak47", headshot: true, dmg_health: 100, ...flags });
    if (flags.burst) fireEvent("weapon_fire", 12.1, undefined, solo, { weapon: "ak47" });
    tracker.complete();
    assert.equal(frag.style, expected);
  }
});
test("a last-second return needs a departure, opponents leaving, and a return", () => {
  const player = { side: "CT", name: "CT1" };
  const round = {
    motion: {
      bomb: { ms: 0, at: [0, 0, 0] },
      players: [player, { side: "T" }],
      frames: [
        [24000, [0, 150, 0, 0], [1, 340, 0, 0]],
        [27000, [0, 700, 0, 0]],
        [33000, [0, 50, 0, 0]],
      ],
    },
  };
  assert.equal(ninjaStart(round, player, 33, 38), 24);
  assert.equal(ninjaStart(round, player, 33, 35), undefined);
  round.motion.frames.splice(1, 1);
  assert.equal(ninjaStart(round, player, 33, 38), undefined);
});
test("personal scoring uses only earlier matches by the same player", () => {
  const play = { player: "A", kills: 2, kind: "multikill", finishedAt: "1" };
  const clips = personalize([
    { ...play, finishedAt: "2", kills: 5, kind: "ace" },
    ...Array.from({ length: 6 }, () => ({ ...play })),
  ]);
  assert.equal(clips[0].personalBonus, 5);
  assert.equal(clips[1].personalBonus, undefined);
});
test("reverse team collapse needs a confirmed loss from a commanding lead", () => {
  const players = Array.from({ length: 10 }, (_, i) => ({ side: i < 5 ? "CT" : "T", name: String(i) }));
  const motion = {
    players,
    frames: [[0], [30000]],
    deaths: [5, 6, 7, 0, 1, 2, 3, 4].map((victim, i) => ({ victim, seconds: i + 1 })),
  };
  const round = {
    motion,
    economy: { players: [], winner: "T" },
    duels: [{ victim: players[4], attacker: players[9], seconds: 8 }],
  };
  assert.equal(lostAdvantage(round)?.kind, "collapse");
  round.economy.winner = "CT";
  assert.equal(lostAdvantage(round), undefined);
});

test("simultaneous grenade double counts once and receives both eliminations", () => {
  const players = Array.from({ length: 10 }, (_, i) => ({ side: i < 5 ? "CT" : "T", name: String(i) }));
  const motion = {
    players,
    frames: [[0], [5000]],
    deaths: [
      { seconds: 1, victim: 0 },
      { seconds: 1, victim: 1 },
    ],
  };
  const duels = [0, 1].map((i) => ({ ...duel(1, "a", "hegrenade"), style: "grenade", victim: players[i] }));
  const round = { number: 1, duels, motion };
  const clips = findRecordingHighlights(
    [round],
    new Set(["a"]),
    new Map([[1, { openingAlive: { CT: 5, T: 5 } }]]),
  );
  assert.equal(clips.length, 1);
  assert.equal(clips[0].kind, "grenade");
  assert.equal(clips[0].context.swing, 34);
  assert.equal(findHighlights([round])[0].kills, 2);
});
