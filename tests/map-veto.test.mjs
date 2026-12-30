import test from "node:test";
import assert from "node:assert/strict";
import { strategy, briefing } from "../src/features/map-veto/strategy.ts";
import { players } from "../src/data/players.ts";
const team = players.slice(0, 5).map((p) => p.steamId);
const maps = ["a", "b", "c"];
const games = Array.from({ length: 8 }, (_, i) => ({
  map: maps[Math.floor(i / 3)],
  teamScore: i < 3 ? [13, 2] : [3, 13],
  finishedAt: String(i),
  stats: team.map((steam64_id) => ({ steam64_id, initial_team_number: 2 })),
}));
test("veto recommendations need comparable evidence, ignore split teams and update after bans", () => {
  const mixed = { ...games[0], stats: games[0].stats.map((p, i) => (i ? p : { ...p, initial_team_number: 3 })) };
  const plan = strategy([...games, mixed], team, maps, []);
  assert.equal(plan.protect.map, "a");
  assert.equal(plan.protect.n, 3);
  assert.equal(plan.avoid.map, "b");
  assert.equal(strategy(games, team, maps, ["a"]).avoid, undefined);
  assert.equal(strategy(games, team, maps, ["a", "b"]).decider, "c");
  assert.equal(strategy(games, team, ["a"], []).decider, undefined);
  assert.equal(strategy(games, team.slice(0, 4), maps, []).protect, undefined);
  assert.equal(
    strategy(
      games.map((g) => ({ ...g, teamScore: [13, 5] })),
      team,
      maps,
      [],
    ).protect,
    undefined,
  );
});
test("side briefing guards tiny samples and distinguishes attack from defense", () => {
  const t = { side: "T", wins: 7, rounds: 20 },
    ct = { side: "CT", wins: 13, rounds: 20 };
  assert.match(briefing([]), /Limited/);
  assert.match(briefing([t, { ...ct, rounds: 9, wins: 8 }]), /Limited/);
  assert.match(briefing([ct, t]), /T entries/);
  assert.match(briefing([{ ...t, wins: 18 }, ct]), /CT retakes/);
  assert.match(briefing([{ ...t, wins: 13 }, ct]), /Close/);
});
