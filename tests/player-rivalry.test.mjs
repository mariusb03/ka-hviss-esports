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
import { archiveLink } from "../src/data/hub.ts";
test("record links prefer a published replay alias and fall back to Leetify", () => {
  const match = { id: "new", previousIds: ["old"] };
  assert.equal(archiveLink(match, (k) => k === "old").href, "#review-old");
  assert.equal(archiveLink(match, () => true).href, "#review-new");
  assert.equal(archiveLink(match, () => false).href, "https://leetify.com/app/match-details/new/overview");
});

import { dna } from "../src/features/players/report/dna.ts";
import { meetingsForName, race } from "../src/features/players/report/rivalry.ts";
test("DNA splits history, weights by rounds, preserves ties and excludes incomplete samples", () => {
  const games = Array.from({ length: 25 }, (_, i) => {
    const g = game(i + 1, 1, 1);
    g.teamScore = i === 24 ? [13, 17] : [13, 7];
    g.stats.push({ ...g.stats[1], steam64_id: players[2].steamId });
    g.stats.forEach((p, j) =>
      Object.assign(p, {
        dpr: i < 5 ? 40 : i === 24 ? 100 : 80,
        flash_assist: j ? 0 : 1,
        mvps: i < 21 ? null : 2,
        rounds_survived_percentage: 0.25,
      }),
    );
    return g;
  });
  const bad = game(26, 2, 1, 3);
  bad.teamScore = [13, 5];
  const dup = { ...games[0], stats: [...games[0].stats, games[0].stats[0]] };
  const result = dna([...games, bad, dup], id);
  assert.equal(result.me.played.length, 25);
  assert.equal(result.axes[0].value, (380 * 80 + 3000) / 410);
  assert.equal(result.axes[0].prior, 40);
  assert.equal(result.axes[0].rank, 1);
  assert.equal(result.axes[4].value, 25);
  assert.equal(result.axes[5].value, undefined);
  assert.equal(result.best.role, "Playmaker");
  assert.equal(result.duos[0].wins, 19);
  assert.equal(rivalries([bad, dup], id, "leetify_rating")[0].shared, 0);
});
test("race resets both sides at five and ties break streaks without scoring", () => {
  assert.deepEqual(race([-1, -1, 0, 1, 1, 1, -1, 1, 1].map((lead) => ({ lead }))), {
    left: 0,
    right: 2,
    leftSets: 1,
    rightSets: 0,
    leader: -1,
    streak: 2,
  });
});
test("comebacks require a prior lost replay, even when two opponents share a name", () => {
  const rows = [
    { key: "new", wins: 4, losses: 0 },
    { key: "new", wins: 0, losses: 2 },
  ];
  assert.deepEqual(meetingsForName(rows), { meetings: 1, revenge: false });
  assert.deepEqual(meetingsForName([...rows, { key: "old", wins: 1, losses: 3 }]), { meetings: 2, revenge: true });
});
