import assert from "node:assert/strict";
import { test } from "node:test";
import { recordDuel } from "../src/replay/review.ts";

const player = (name, side) => ({ id: name, name, side });
const entry = player("Entry", "T"),
  support = player("Support", "T");
const anchor = player("Anchor", "CT"),
  rotator = player("Rotator", "CT");
const kill = (round, seconds, attacker, victim) =>
  recordDuel(round, { seconds, attacker, victim, weapon: "ak47" });

test("a teammate can trade at five seconds, including a countertrade", () => {
  const round = { number: 1, duels: [] };
  kill(round, 1, anchor, entry);
  kill(round, 6, support, anchor);
  kill(round, 7, rotator, support);
  assert.deepEqual(
    round.duels.map((d) => [d.tradedVictim, d.delay]),
    [
      [undefined, undefined],
      ["Entry", 5],
      ["Anchor", 1],
    ],
  );
});

test("team kills, suicides, late responses and deaths in other rounds do not count as trades", () => {
  const round = { number: 1, duels: [] };
  kill(round, 0, anchor, rotator);
  kill(round, 0, entry, entry);
  kill(round, 1, anchor, entry);
  kill(round, 6.01, support, anchor);
  assert.equal(round.duels.length, 2);
  assert.equal(round.duels[1].delay, undefined);
  const next = { number: 2, duels: [] };
  kill(next, 7, rotator, support);
  assert.equal(next.duels[0].delay, undefined);
});
