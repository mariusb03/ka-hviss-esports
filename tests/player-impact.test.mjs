import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../src/data/players.ts";
import { playerImpact } from "../src/features/matches/player-impact.ts";
const { name, steamId } = players[0];
const actor = { name, id: "2", side: "CT" };
const lineup = [{ name, steam64_id: steamId }];
function kill(seconds, extra = {}) {
  return { seconds, attacker: actor, victim: { side: "T", name: "Enemy" }, weapon: "ak47", ...extra };
}
function track(duels, roster = [actor], winner = "main") {
  return playerImpact(
    [{ number: 1, duels, economy: { players: roster } }],
    [{ number: 1, side: "CT", winner }],
    [{ number: 1, clutch: { name, opponents: 2, ms: 3000 } }],
    lineup,
  )[0];
}
test("impact preserves overlaps, zero-delay trades, clutch evidence and final kill timing", () => {
  const result = track([kill(0, { weapon: "world" }), kill(1.1005), kill(5.125, { delay: 0 })]);

  assert.deepEqual(
    result.events.map((e) => [e.kind, e.ms]),
    [
      ["Opening", 1101],
      ["Clutch", 3000],
      ["Trade", 5125],
      ["Multikill", 5125],
    ],
  );
});
test("impact rejects ambiguous slot names, wrong sides and unrelated Steam ids", () => {
  assert.equal(track([kill(1)], [actor, actor]), undefined);
  assert.equal(track([kill(1)], [{ ...actor, side: "T" }]), undefined);
  assert.equal(track([kill(1, { attacker: { ...actor, id: players[1].steamId } })]), undefined);
  assert.equal(track([kill(1, { attacker: { ...actor, id: steamId } })], []).events[0].kind, "Opening");
});
test("an opponent opener and losing side do not earn an opening or clutch", () => {
  const result = track(
    [kill(1, { attacker: { name: "Enemy", side: "T", id: "1" }, victim: actor }), kill(2)],
    [actor],
    "opponent",
  );

  assert.deepEqual(result.events, []);
});
