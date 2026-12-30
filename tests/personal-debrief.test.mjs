import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../src/data/players.ts";
import { previous, enrich, form, mission, partner, tape } from "../src/features/matches/debrief.ts";
import { parseRoute } from "../src/routes.ts";
const [a, b] = players.map((p) => ({ steam64_id: p.steamId, name: p.name, initial_team_number: 2 }));
const game = (i) => ({
  id: String(i),
  finishedAt: new Date(1000 * i).toISOString(),
  mode: "premier",
  stats: [{ ...a, dpr: i, leetify_rating: i / 100, flash_assist: 0 }],
});
test("debrief anchors the last 20 same-mode appearances at the requested alias", () => {
  const history = Array.from({ length: 30 }, (_, i) => game(i));
  history[26].previousIds = ["old"];
  history[25].mode = "wingman";
  history[24].stats = [b];
  history[23].previousIds = ["26"];
  const prior = previous(history, "old", a.steam64_id);
  assert.equal(prior.length, 20);
  assert.equal(prior[0].g.id, "22");
  assert.equal(previous(history, "unknown", a.steam64_id).length, 0);
  const stats = enrich({ ...a, flash_assist: 2, total_kills: 0 }, history[26]);
  assert.equal(stats.flash_assist, 2);
  assert.equal(stats.total_kills, 0);
  assert.equal(stats.dpr, 26);
  assert.equal(form(stats, prior).find((m) => m.key === "leetify_rating").delta, 13.5);
  assert.equal(form(stats, prior.slice(0, 2))[0].avg, undefined);
  assert.equal(form(stats, prior.slice(0, 4))[0].best, false);
});
test("targets distinguish missing data from recorded zeroes", () => {
  assert.equal(mission(a), undefined);
  assert.equal(mission({ ...a, flash_assist: 0 }).key, "flash_assist");
  assert.equal(mission({ ...a, trade_kills_succeed: 0 }).key, "trade_kills_succeed");
  assert.equal(mission({ ...a, dpr: 78 }).target, 80);
});
test("trade partner requires same side and confirmed names", () => {
  const index = [a, b].map((p, i) => ({
    name: p.name,
    initialSide: "T",
    exchanges: [{ victim: i ? a.name : b.name, avenged: i + 1 }],
  }));
  assert.equal(partner(a, [a, b], index).total, 3);
  const oneWay = partner(a, [a, b], [index[0], { ...index[1], exchanges: undefined }]);
  assert.equal(oneWay.mine, 1);
  assert.equal(oneWay.theirs, 0);
  assert.equal(partner(a, [a, { ...b, initial_team_number: 3 }], index), undefined);
  assert.equal(partner(a, [a, b], [...index, index[0]]), undefined);
});
test("film chooses distinct verified rounds with a positive play and a review opportunity", () => {
  const rounds = Array.from({ length: 6 }, (_, i) => ({
    number: i + 1,
    side: "CT",
    winner: i === 5 ? "main" : "opponent",
  }));
  const plays = tape(
    [
      { round: 6, ms: 1000, kind: "Opening" },
      { round: 6, ms: 5000, kind: "Clutch" },
    ],
    [
      [1, 200],
      [2, 300],
      [3, 400],
      [7, 900],
    ],
    rounds,
    50,
    1,
    5,
  );
  assert.equal(plays.length, 3);
  assert.equal(new Set(plays.map((p) => p.round)).size, 3);
  assert.ok(plays.some((p) => p.kind === "Clutch"));
  assert.ok(plays.some((p) => p.kind === "Untraded"));
  assert.ok(plays.every((p) => p.round < 7 && Math.abs(p.change) <= Math.abs(plays[0].change)));
  assert.equal(tape([], [[1, 200]], rounds, 50, 13, 7)[0].change, undefined);
  assert.equal(tape([], [], [], 50).length, 0);
});
test("debrief links preserve player selection", () => {
  const route = parseRoute("review-93daa733-c6c3-4ded-b302-ae76d4909e2c/debrief?player=" + a.steam64_id);
  assert.equal(route.props.tab, "debrief");
  assert.equal(route.props.player, a.steam64_id);
});
