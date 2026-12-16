import test from "node:test";
import assert from "node:assert/strict";
import { verifiedScores, scoreLabel } from "../src/replay/verified-scores.ts";

test("clip scores use roster order, preserve aliases and suppress ambiguous results", () => {
  const scores = verifiedScores([
    { id: "dust", teamScore: [9, 13], previousIds: ["old", "conflict"] },
    { id: "win", teamScore: [13, 0], previousIds: ["conflict"] },
    { id: "draw", teamScore: [15, 15] },
    { id: "overtime", teamScore: [13, 16] },
    { id: "missing" },
    { id: "invalid", teamScore: [-1, 1] },
  ]);
  assert.equal(scoreLabel(scores.dust), "Loss 9–13");
  assert.equal(scores.old, scores.dust);
  assert.equal(scoreLabel(scores.overtime), "Loss 13–16");
  assert.equal(scoreLabel(scores.draw), "Draw 15–15");
  assert.equal(scoreLabel(scores.win), "Win 13–0");
  for (const id of ["conflict", "missing", "invalid"]) assert.equal(scoreLabel(scores[id]), "");
  assert.equal(scoreLabel("—"), "");
});
