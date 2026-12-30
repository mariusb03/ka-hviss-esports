import test from "node:test";
import assert from "node:assert/strict";
import { players } from "../src/data/players.ts";
import { recapAwards, roundStory, newBadges } from "../src/features/arcade/recap.ts";

test("top ratings preserve ties and exclude outsiders and missing values", () => {
  const rows = [1, 1, 0, null].map((leetify_rating, i) => ({ steam64_id: players[i].steamId, leetify_rating }));
  const { ranked, scenes } = recapAwards([...rows, { steam64_id: "other", leetify_rating: 5 }]);
  assert.equal(ranked.length, 3);
  assert.deepEqual(scenes[0].leaders, players.slice(0, 2));
  assert.equal(recapAwards(rows.slice(0, 2)).scenes.length, 0);
});
test("momentum requires complete rounds consistent with the final score", () => {
  const rounds = ["main", "main", "opponent"].map((winner, i) => ({ winner, number: i + 1 }));
  assert.ok(roundStory(rounds, "2–1"));
  assert.equal(roundStory(rounds, "1–2"), undefined);
  assert.equal(roundStory(rounds.slice(1), "1–1"), undefined);
  assert.equal(roundStory([{ number: 1 }], "0–1"), undefined);
});
test("badge debuts use match aliases and ignore future matches", () => {
  const game = (id) => ({
    id,
    finishedAt: "2026-01-0" + id,
    previousIds: ["old" + id],
    stats: [{ steam64_id: players[0].steamId, total_kills: 25 }],
  });
  assert.equal(newBadges([game(3), game(2)], "old2")[0].title, "Heavy hitter");
  assert.deepEqual(newBadges([game(2), game(1)], "2"), []);
});
test("ADR leaders need 100 damage per round to earn Triple digits", () => {
  const title = (dpr) => recapAwards([{ steam64_id: players[0].steamId, dpr }]).scenes[0].title;
  assert.equal(title(99.99), "ADR leader");
  assert.equal(title(100), "Triple digits");
});
