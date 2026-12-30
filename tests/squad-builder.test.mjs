import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../src/data/players.ts";
import { scout, rosterIds, lineup, record } from "../src/features/squad-builder/model.ts";
const ids = players.map((p) => p.steamId);
const five = ids.slice(0, 5);
function match(i, team = five) {
  return {
    id: String(i),
    map: "de_nuke",
    stats: team.map((steam64_id, j) => ({
      steam64_id,
      initial_team_number: 2,
      flash_assist: j,
      leetify_rating: i / 100,
    })),
    teamScore: [13, i === 1 ? 13 : i === 2 ? 16 : 9],
  };
}
test("draft seeds exclude duplicates and outsiders and cap at five", () => {
  assert.deepEqual(rosterIds(["other", ids[0], ...ids].join(",")), five);
  assert.deepEqual(rosterIds(""), []);
});
test("builder separates exact fives, shared duos and unrated samples", () => {
  const other = ids.slice(1, 6);
  const mixed = match(7);
  mixed.stats[0].initial_team_number = 3;
  const data = scout([mixed, match(6, other), match(5, other), ...[1, 2, 3, 4].map((i) => match(i))], {});
  assert.deepEqual(data.recent, other);
  assert.deepEqual(data.regular, five.toSorted());
  const team = lineup(data, five);
  assert.equal(record(team.shared), "2W · 1D · 1L");
  assert.equal(team.maps[0].list.length, 4);
  assert.equal(team.pairs.length, 6);
  assert.equal(team.entry, undefined);
  assert.equal(team.support.id, five[4]);
  assert.ok(Math.abs(team.slots[1].delta + 1) < 1e-6);
  assert.equal(lineup(data, other).slots[1].delta, undefined);
  assert.equal(lineup(scout([match(1), match(2)], {}), five).support, undefined);
  assert.equal(lineup(data, [ids[0]]).shared.length, 0);
  assert.equal(record(lineup(data, ids.slice(3, 8)).shared), "No games");
});
