import test from "node:test";
import assert from "node:assert/strict";
import { streak, honors } from "../src/data/honors.ts";
test("streaks stop at draws and unknown results", () => {
  assert.equal(streak(["Win", "Unknown", "Win", "Win", "Draw", "Win"]), 2);
});
test("trophy evidence requires one season and a winning clutch", () => {
  const matches = ["2026-05-12", "2026-08-12", "2026-08-17"].map((finishedAt) => ({
    finishedAt,
    mode: "matchmaking",
    stats: [
      { steam64_id: "a", multi5k: 1 },
      { steam64_id: "b", multi5k: 5 },
    ],
  }));
  const medals = honors(matches, "a", [{ kind: "failed-clutch", clutch: 5 }], null);
  assert.equal(medals.find((m) => m.label === "Season sweep").value, 2);
  assert.deepEqual(
    medals.filter((m) => m.earned).map((m) => m.label),
    ["Full house"],
  );
});
