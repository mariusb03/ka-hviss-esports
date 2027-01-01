import test from "node:test";
import assert from "node:assert/strict";
import { activity, weekly, fresh } from "../src/features/ranked/activity.ts";
import { players } from "../src/data/players.ts";
const me = players[0];
const day = 86400000;
const now = Date.parse("2026-12-30T15:00Z");
const { start, rival, stat } = weekly([], me, now);
const game = (n, a = 20, b = 8) => ({
  id: "g" + n,
  key: "g" + n,
  finishedAt: new Date(start + n * 60000).toISOString(),
  mode: "matchmaking",
  teamScore: [13, 8],
  stats: [me, rival].map((p, i) => ({ steam64_id: p.steamId, initial_team_number: 2, [stat]: i ? b : a })),
});

test("weekly rotation pairs the whole squad reciprocally with a new opponent each week", () => {
  for (const p of players) {
    const met = new Set();
    for (let i = 0; i < 7; i++) {
      const t = now + i * 7 * day;
      const q = weekly([], p, t);
      assert.notEqual(q.rival, p);
      assert.equal(weekly([], q.rival, t).rival, p);
      met.add(q.rival);
    }
    assert.equal(met.size, 7);
  }
});
test("revenge, draws, missing readings, wrong mode, decisive games and week reset", () => {
  const games = [
    game(-1, 0, 1),
    game(1, 4, 4),
    game(2, null),
    { ...game(3), mode: "other" },
    game(4),
    game(5, 1, 2),
    game(6),
    game(7, 1, 2),
  ];
  const feed = activity(games.toReversed(), me, now);
  assert.equal(feed.duel.rematch, true);
  assert.deepEqual(
    feed.duel.rounds.map((r) => r.game.key),
    ["g4", "g5", "g6"],
  );
  assert.equal(feed.duel.wins, 2);
  assert.equal(activity(games, rival, now).duel.losses, 2);
  const next = activity(games, me, start + 7 * day);
  assert.equal(next.duel.wins, 0);
  assert.ok(next.items.some((i) => i.title === "Challenge won"));
  assert.equal(fresh(now - 31 * day, now), false);
});
test("season trophies unlock once at the right match and the crown waits for Oslo midnight", () => {
  const games = Array.from({ length: 12 }, (_, i) => game(i + 1));
  const live = activity(games, me, now);
  assert.equal(live.items.filter((i) => i.kind === "Trophies").length, 3);
  assert.equal(live.items.find((i) => i.title === "Vanguard unlocked").at, start + 5 * 60000);
  const closed = activity(games, me, Date.parse("2026-12-31T23:00Z"));
  assert.equal(closed.items[0].title, "Season crown");
  assert.equal(new Set(closed.items.map((i) => i.key)).size, closed.items.length);
  assert.ok(closed.items.every((v, i, a) => i === 0 || v.at <= a[i - 1].at));
});
test("a rival passing an absent player uses the Home dismissal key", () => {
  const games = [game(1), game(2), game(3)];
  games.forEach((g, i) => {
    g.stats = [g.stats[i ? 1 : 0]];
  });
  const feed = activity(games, me, now);
  assert.deepEqual(
    feed.items.filter((i) => i.kind === "Rivalries").map((i) => i.key),
    ["nupix:rank-alert:" + me.steamId + ":2026-12:g3"],
  );
});
