import assert from "node:assert/strict";
import test from "node:test";
import { findHighlights, findRecordingHighlights } from "../src/replay/highlights.ts";
import { highlightClipKey, highlightVideoPath } from "../src/replay/video-format.ts";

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

test("modern assets distinguish two plays at the same time and preserve v2 paths", () => {
  const clip = { round: 4, momentMs: 1600, name: "Nupix", kills: 1 };
  assert.equal(highlightVideoPath("match", clip, 2), "highlight-videos/match/v2/round-4.mp4");
  assert.equal(highlightClipKey(clip), "4-1600");
  assert.equal(highlightVideoPath("match", { ...clip, sequence: 2 }), "highlight-videos/match/v3/round-4-1600-2.mp4");
});
