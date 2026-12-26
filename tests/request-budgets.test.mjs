import assert from "node:assert/strict";
import { setImmediate as flush } from "node:timers/promises";
import test from "node:test";
import handler from "../api/matches.ts";
import { players } from "../shared/players.ts";
import { readJsonResult } from "../src/data/http.ts";
import { getTeamMatches } from "../server/application/teamMatches.ts";

const game = {
  id: "bb2bfc00-1111-4444-a111-111111111111",
  finished_at: "2026-12-10T11:30:00Z",
  map_name: "de_nuke",
  data_source: "matchmaking",
  stats: players
    .slice(0, 2)
    .map(({ steamId }) => ({ steam64_id: steamId, initial_team_number: 2, total_kills: 0 })),
  team_scores: [
    { team_number: 2, score: 13 },
    { team_number: 3, score: 0 },
  ],
};

test("11-second histories return one recent feed, without waiting for five-second profiles or retrying the roster", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 0 });
  t.mock.method(performance, "now", () => Date.now());
  const previous = process.env.LEETIFY_API_KEY;
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    if (previous === undefined) delete process.env.LEETIFY_API_KEY;
    else process.env.LEETIFY_API_KEY = previous;
  });
  const deadlines = [];
  t.mock.method(AbortSignal, "timeout", (ms) => {
    deadlines.push(ms);
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException("Timeout", "TimeoutError")), ms);
    return controller.signal;
  });
  const requests = [];
  const headers = new Headers();
  t.mock.method(globalThis, "fetch", async (url, { signal }) => {
    requests.push(url);
    if (url.startsWith("/api/")) {
      return handler(
        { query: { limit: "18" } },
        {
          setHeader: (name, value) => headers.set(name, value),
          status(code) {
            assert.equal(code, 200);
            return this;
          },
          json: (data) => Response.json(data, { headers }),
        },
      );
    }
    const matches = new URL(url).pathname.endsWith("/matches");
    await new Promise((resolve) => setTimeout(resolve, matches ? 11000 : 5000));
    signal.throwIfAborted();
    return Response.json(matches ? [game] : {});
  });
  const pending = readJsonResult("/api/matches?limit=18", new AbortController().signal);
  t.mock.timers.tick(11000);
  const result = await pending;
  assert.equal(result.partial, true);
  assert.equal(result.until, 0);
  assert.equal(result.data[0].id, game.id);
  assert.equal(result.data[0].stats[0].cs_rating_after, null);
  assert.equal(result.data[0].stats[0].total_kills, 0);
  assert.equal(headers.get("Vercel-CDN-Cache-Control"), "s-maxage=30");
  assert.deepEqual(deadlines, [15000, ...players.map(() => 12000)]);
  t.mock.timers.tick(21000);
  await flush();
  assert.equal(requests.length, 1 + players.length);
});

test("the remaining match budget caps optional enrichment and the leaderboard has a shorter upstream deadline", async () => {
  for (const [elapsed, expected] of [
    [10, 3000],
    [9900, 2100],
    [10500, 1500],
    [10501, 0],
    [12000, 0],
  ]) {
    let now = 0;
    const calls = [];
    const result = await getTeamMatches(
      {
        async matches(id, ms) {
          assert.equal(ms, 12000);
          now = elapsed;
          return id === players[0].steamId ? [game] : [];
        },
        async profile(id, ms) {
          calls.push([id, ms]);
          return {};
        },
      },
      { kind: "single", matchId: game.id },
      () => now,
    );
    assert.equal(result.kind, "single");
    assert.equal(result.profilesComplete, Boolean(expected));
    assert.deepEqual(calls, expected ? [[players[0].steamId, expected]] : []);
  }
  const historyCalls = [];
  const board = await getTeamMatches(
    {
      async matches(id, ms) {
        historyCalls.push(ms);
        return [game];
      },
      async profile() {
        throw new Error("unexpected profile");
      },
    },
    { kind: "leaderboards" },
  );
  assert.deepEqual(
    historyCalls,
    players.map(() => 7000),
  );
  assert.deepEqual(board.rows()[0].teamScore, [13, 0]);
});
