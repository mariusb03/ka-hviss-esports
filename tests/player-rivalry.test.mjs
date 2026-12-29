import assert from "node:assert/strict";
import test from "node:test";
import { players } from "../src/data/players.ts";
import { careerGames, personalBest, rivalries } from "../src/features/players/report/rivalry.ts";
const id = players[0].steamId;
function game(day, a, b, side = 2) {
  return {
    id: "game-" + day,
    finishedAt: new Date(Date.UTC(2026, 0, day)).toISOString(),
    stats: [a, b].map((leetify_rating, i) => ({
      steam64_id: players[i].steamId,
      initial_team_number: i ? side : 2,
      leetify_rating,
    })),
  };
}
test("records preserve negatives, zeros and newest ties and exclude invalid dates", () => {
  const games = careerGames(
    [game(1, -1, 1), game(2, 0, 2), game(3, 0, 3), { ...game(4, 4, 4), finishedAt: "" }],
    id,
  );
  assert.equal(personalBest(games, id, "leetify_rating").game.id, "game-3");
  assert.equal(personalBest(games.slice(2), id, "leetify_rating").value, -1);
  assert.equal(personalBest(games, id, "dpr"), undefined);
});
test("rivals use last ten eligible games, separating ties and skipping missing or opposing lines", () => {
  const games = careerGames(
    [
      ...Array.from({ length: 10 }, (_, i) => game(i + 1, 1, 0)),
      game(11, 0, 0),
      game(12, -1, 0),
      game(13, 4, null),
      game(14, 4, 1, 3),
      game(15, 5, NaN),
    ],
    id,
  );
  const [pair] = rivalries(games, id, "leetify_rating");
  assert.deepEqual([pair.ahead, pair.behind, pair.ties], [8, 1, 1]);
  assert.equal(pair.rounds[0].game.id, "game-12");
  assert.equal(pair.rounds.at(-1).game.id, "game-3");
  assert.equal(rivalries(games, id, "dpr")[0].rounds.length, 0);
});
import { archiveLink } from "../src/features/players/report/rivalry.ts";
test("record links prefer a published replay alias and fall back to Leetify", () => {
  const match = { id: "new", previousIds: ["old"] };
  assert.equal(archiveLink(match, (k) => k === "old").href, "#review-old");
  assert.equal(archiveLink(match, () => true).href, "#review-new");
  assert.equal(archiveLink(match, () => false).href, "https://leetify.com/app/match-details/new/overview");
});
