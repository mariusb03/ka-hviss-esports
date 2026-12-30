import test from "node:test";
import assert from "node:assert/strict";
import { chapters, roundHeadline, chapterMoment } from "../src/features/matches/storyline.ts";
import { roundOdds } from "../src/features/matches/probability.ts";
import { parseRoute } from "../src/routes.ts";
const odds = (seq) =>
  roundOdds(
    [...seq].map((s, i) => ({ number: i + 1, winner: s === "W" ? "main" : "opponent" })),
    50,
  );
test("story chapters distinguish closing a gap from a partial recovery", () => {
  const points = odds("LLLWWWLLWW");
  const picks = chapters(
    points,
    [
      { kind: "clutch", round: 6 },
      { kind: "low-buy", round: 4 },
    ],
    new Set([8]),
  );
  const at = (title) => picks.find((c) => c.title === title)?.round;
  assert.equal(at("Back from −3"), 6);
  assert.equal(at("3 straight"), 6);
  assert.equal(at("Clutch"), 6);
  assert.equal(at("Low-buy upset"), 4);
  assert.equal(at("On film"), 8);
  assert.equal(
    Math.abs(points[at("Biggest swing") - 1].change),
    Math.max(...points.map((p) => Math.abs(p.change))),
  );
  assert.equal(
    chapters(odds("LLLLWWW"), [], new Set()).some((c) => c.title.startsWith("Back")),
    false,
  );
  assert.equal(roundHeadline(points[5], points), "All square");
});
test("only completed scores call the match and only round links expand breakdowns", () => {
  const points = odds("W".repeat(13));
  assert.equal(roundHeadline(points[11], points), "12 wins in a row");
  assert.equal(roundHeadline(points[12], points), "Match secured");
  const base = "review-93daa733-c6c3-4ded-b302-ae76d4909e2c/";
  for (const [part, expected] of [
    ["rounds/13?breakdown=1", true],
    ["rounds/13", false],
    ["rounds?breakdown=1", false],
    ["highlights?breakdown=1", false],
  ])
    assert.equal(parseRoute(base + part).props.breakdown, expected);
});
test("two stories in the same round keep distinct replay times", () => {
  const events = [
    { kind: "clutch", round: 4, ms: 56000 },
    { kind: "low-buy", round: 4, ms: 0 },
  ];
  const picks = chapters(odds("WWWW"), events, new Set([4]));
  for (const event of events) {
    const pick = picks.find((p) => p.kind === event.kind);
    assert.equal(chapterMoment(events, pick.round, pick.kind), event);
  }
  assert.equal(chapterMoment(events, 4, "film"), undefined);
});
