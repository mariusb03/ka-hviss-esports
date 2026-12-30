import test from "node:test";
import assert from "node:assert/strict";
import { pairings, changes, scoredTeam, tradeRecord } from "../src/features/chemistry/pairings.ts";
import { players } from "../src/data/players.ts";
const [a, b, c] = players
  .slice(0, 3)
  .map(({ steamId, name }) => ({ steam64_id: steamId, name, initial_team_number: 2 }));
const game = (id, stats, teamScore = [13, 7]) => ({ id, stats, teamScore });
const demo = [
  { name: a.name, initialSide: "T", exchanges: [{ victim: b.name.toUpperCase(), avenged: 2, chances: 5 }] },
  { name: b.name, initialSide: "T", exchanges: [{ victim: a.name, avenged: 0, chances: 3 }] },
];
test("duos require a scored, single-side roster and no duplicate rows", () => {
  for (const g of [
    game("mixed", [a, b, { ...c, initial_team_number: 3 }]),
    game("unknown", [a, { ...b, initial_team_number: 0 }]),
    game("dup", [a, a, b]),
    game("pending", [a, b], null),
  ])
    assert.equal(scoredTeam(g), false);
  const board = pairings([game("draw", [a, b], [12, 12]), game("win", [a, b])], {});
  assert.equal(board.pairs[0].draws, 1);
  assert.equal(board.pairs[0].wins, 1);
  assert.equal(board.best, undefined);
});
test("trades keep each direction, reject ambiguous rows and join aliases once", () => {
  const g = { ...game("now", [a, b]), previousIds: ["old"] };
  const count = (index) => tradeRecord([g], a.steam64_id, b.steam64_id, index);
  assert.deepEqual(count({ old: demo }), { trades: 2, chances: 5, demos: 1 });
  assert.equal(count({ old: demo, now: demo }).chances, 5);
  assert.equal(count({ old: [...demo, demo[1]] }).chances, 0);
  assert.equal(tradeRecord([g], b.steam64_id, a.steam64_id, { old: demo }).chances, 3);
  const board = pairings(
    Array.from({ length: 5 }, (_, i) => game(String(i), [a, b])),
    { 0: demo, 1: demo, 2: demo },
  );
  assert.equal(board.cover.trades, 6);
  assert.equal(board.cover.chances, 24);
});
test("each player's baseline excludes shared games and keeps zeros distinct from missing stats", () => {
  const shared = game("together", [
    { ...a, dpr: 0, leetify_rating: 0 },
    { ...b, dpr: 40 },
  ]);
  const apart = game("solo", [{ ...a, dpr: 60, leetify_rating: -0.01 }], [4, 13]);
  const [one, two] = changes([shared, apart], [shared], a.steam64_id, b.steam64_id);
  assert.equal(one.rating.delta, 1);
  assert.equal(one.adr.delta, -60);
  assert.equal(one.wins.delta, 100);
  assert.equal(two.rating.together.n, 0);
  assert.equal(two.wins.delta, undefined);
});
test("ranked highlights and the expanded list use the same five-game floor", () => {
  const samples = [
    ...Array.from({ length: 4 }, (_, i) => game("short" + i, [a, b])),
    ...Array.from({ length: 5 }, (_, i) => game("long" + i, [a, c], [2, 13])),
  ];
  const board = pairings(samples, {});
  assert.equal(board.pairs[0].list.length, 4);
  assert.equal(board.ranked.length, 1);
  assert.equal(board.ranked[0], board.best);
  assert.equal(board.lowest, undefined);
  assert.equal(board.cover, undefined);
});
