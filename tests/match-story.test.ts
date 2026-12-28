import assert from "node:assert/strict";
import { test } from "node:test";
import { players } from "../shared/players.ts";
import { storyFor, nextRound } from "../src/features/stories/story.ts";

const id = players[0].steamId;
function game(day: number, kills: number, adr?: number, mode = "matchmaking") {
  return {
    id: String(day),
    key: String(day),
    finishedAt: new Date(Date.UTC(2026, 10, day)).toISOString(),
    mode,
    stats: players.slice(0, 2).map((p, i) => ({
      steam64_id: p.steamId,
      name: p.name,
      initial_team_number: 2,
      total_kills: i ? 5 : kills,
      dpr: adr,
    })),
  };
}
test("stories exclude the latest result, duplicates, unknown damage and other modes from the baseline", () => {
  const last = game(10, 0, 0);
  const story = storyFor(
    [game(7, 4, 90), game(8, 9), game(9, 8, 120, "wingman"), game(6, 5, 70), last, last],
    id,
  )!;
  assert.equal(story.current, 0);
  assert.equal(story.average, 80);
  assert.equal(story.delta, -80);
  assert.deepEqual(
    story.previous.map((s) => s.value),
    [90, 70],
  );
  assert.deepEqual(
    story.rivals[0].rounds.map((s) => s.margin),
    [-5, 4, -1, 0],
  );
  assert.equal(story.rivals[0].tied, 1);
});
test("a kill baseline is bounded and missing values are never counted as ties", () => {
  const games = Array.from({ length: 15 }, (_, i) => game(i + 1, i));
  const story = storyFor(games, id)!;
  assert.equal(story.average, 11);
  assert.equal(story.delta, 3);
  assert.equal(story.rivals[0].rounds.length, 10);
  const one = game(1, 0);
  one.stats.pop();
  assert.equal(storyFor([one], id)?.delta, undefined);
  assert.deepEqual(storyFor([one], id)?.rivals, []);
  assert.equal(storyFor([{ ...one, finishedAt: "invalid" }], id), undefined);
});
test("advice requires evidence and honors a measured zero", () => {
  assert.equal(nextRound({}), undefined);
  assert.match(nextRound({ flash_assist: 0 })!, /No flash assists/);
  assert.match(nextRound({ trade_kill_attempts: 0, trade_kill_opportunities: 4 })!, /0 of 4/);
  assert.match(nextRound({ utility_on_death_avg: 351.6 })!, /352/);
});
