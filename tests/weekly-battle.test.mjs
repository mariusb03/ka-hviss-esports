import test from "node:test";
import assert from "node:assert/strict";
import { weeklyCandidates, shortlist, candidateId, validVotes } from "../src/replay/weekly-battle.ts";

test("latest represented UTC week excludes earlier, invalid, reverse and duplicate entries", () => {
  const play = { matchId: "a", round: 1, momentMs: 10, kills: 3, finishedAt: "2026-12-14T00:00:00Z" };
  const ace = { ...play, round: 2, kills: 5, kind: "ace", finishedAt: "2026-12-20T23:59:59Z" };
  assert.deepEqual(
    weeklyCandidates([
      play,
      { ...play },
      { ...play, round: 3, finishedAt: "2026-12-13T23:59:59Z" },
      ace,
      { ...ace, kind: "whiff", finishedAt: "2026-12-21T00:00:00Z" },
      { ...play, finishedAt: "bad" },
    ]),
    [ace, play],
  );
  assert.deepEqual(weeklyCandidates([]), []);
});
test("old votes are restricted to the current roster and contenders", () => {
  assert.deepEqual(validVotes({ a: "x", b: "old", guest: "x" }, ["a", "b"], ["x"]), { a: "x" });
  assert.deepEqual(validVotes(null, [], []), {});
});

test("new high-ranking plays do not erase earlier nominations", () => {
  const plays = Array.from({ length: 8 }, (_, round) => ({ matchId: "a", round, momentMs: 10 }));
  const votes = { a: candidateId(plays[6]), b: candidateId(plays[6]) };
  assert.deepEqual(shortlist(plays, votes), [...plays.slice(0, 5), plays[6]]);
  assert.deepEqual(shortlist(plays, {}), plays.slice(0, 5));
});
