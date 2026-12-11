import assert from "node:assert/strict";
import test from "node:test";
import { findHighlights, findRecordingHighlights } from "../src/replay/highlights.ts";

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

test("recording picks three distinct rounds and fills with a single kill when needed", () => {
  const clips = findRecordingHighlights([
    { number: 1, duels: [duel(1, "a")] },
    { number: 2, duels: [duel(2, "a"), duel(5, "a"), duel(9, "a"), duel(35, "a"), duel(38, "a")] },
    { number: 3, duels: [duel(1, "a"), duel(4, "a")] },
    { number: 4, duels: [duel(4, "a")] },
  ], new Set(["a"]));
  assert.deepEqual(clips.map(({ round, kills }) => [round, kills]), [[2, 3], [3, 2], [1, 1]]);
});
