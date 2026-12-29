import assert from "node:assert/strict";
import test from "node:test";
import { players } from "../src/data/players.ts";
import { sessionHeaders, squadLeaders, momentum } from "../src/features/matches/session.ts";
function game(hour) {
  return {
    id: String(hour),
    finished_at: new Date(Date.UTC(2026, 1, 2, hour)).toISOString(),
    team_scores: [
      { team_number: 2, score: 3 },
      { team_number: 3, score: 1 },
    ],
    stats: players
      .slice(0, 2)
      .map((p, i) => ({ steam64_id: p.steamId, initial_team_number: 2, leetify_rating: -i })),
  };
}
test("sessions cross midnight and filtering preserves boundaries but excludes hidden scores", () => {
  const list = [game(2), game(0), game(-2), game(-5)];
  const groups = sessionHeaders(list, [list[0], list[2], list[3]]);
  assert.equal(groups.size, 2);
  assert.equal(groups.get("2").record.Win, 2);
  assert.equal(groups.get("2").margin, 4);
  list[0].team_scores = undefined;
  assert.equal(sessionHeaders(list, list).get("2").record.Unknown, 1);
});
test("squad MVP respects ties, zero and missing data", () => {
  const match = game(1);
  assert.equal(squadLeaders(match).length, 1);
  match.stats.push({ ...match.stats[1], leetify_rating: 0.8 });
  assert.equal(squadLeaders(match)[0].steam64_id, players[0].steamId);
  match.stats[1].leetify_rating = 0;
  assert.equal(squadLeaders(match).length, 2);
  match.stats[1].leetify_rating = null;
  assert.deepEqual(squadLeaders(match), []);
});
test("momentum requires consecutive round winners that reconcile to the official score", () => {
  const rounds = ["opponent", "main", "main", "main"].map((winner, i) => ({ number: i + 1, winner }));
  const flow = momentum(game(1), rounds);
  assert.equal(flow.longest, 3);
  assert.equal(flow.end, 4);
  assert.equal(flow.steps[2].score, "2–1");
  assert.equal(momentum(game(1), rounds.slice(1)), undefined);
  assert.equal(momentum(game(1), rounds.toReversed()), undefined);
  rounds[0].winner = "main";
  assert.equal(momentum(game(1), rounds), undefined);
});
