import assert from "node:assert/strict";
import { test } from "node:test";
import matches from "../api/matches.ts";
import ratings from "../api/ratings.ts";
import { players } from "../shared/players.ts";

const [first, second] = players;
const id = "08ef8491-0c95-4cbb-8ab8-538a38ccc111";
const fullCache = "s-maxage=180, stale-while-revalidate=60";
const history = Array.from({ length: 20 }, (_, i) => ({
  id: i === 19 ? id : `match-${i}`,
  finished_at: `2026-11-${String(i + 1).padStart(2, "0")}T12:00:00Z`,
  data_source: "matchmaking",
  map_name: "de_train",
  stats: [
    { steam64_id: first.steamId, initial_team_number: 2, leetify_rating: i },
    { steam64_id: second.steamId, initial_team_number: 3 },
  ],
}));

function mockLeetify(t, respond) {
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    delete process.env.LEETIFY_API_KEY;
  });
  return t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    return respond(url.searchParams.get("steam64_id"), url.pathname.endsWith("/matches"), options);
  });
}

async function request(handler, query = {}) {
  const headers = new Map();
  return handler(
    { query },
    {
      setHeader(name, value) {
        headers.set(name, value);
      },
      status(code) {
        this.code = code;
        return this;
      },
      json(body) {
        return { status: this.code, cache: headers.get("Vercel-CDN-Cache-Control"), body };
      },
    },
  );
}

test("complete histories keep long caching and 9/18 newest matches even if every profile fails", async (t) => {
  const timeout = t.mock.method(AbortSignal, "timeout");
  const signals = [];
  mockLeetify(t, (steamId, isHistory, options) => {
    signals.push(options.signal);
    if (isHistory) return Response.json(steamId === first.steamId ? history : []);
    return new Response(null, { status: 503 });
  });
  for (const [query, count] of [
    [{}, 9],
    [{ limit: "18" }, 18],
    [{ limit: "19" }, 9],
  ]) {
    const { status, body, cache } = await request(matches, query);
    assert.equal(status, 200);
    assert.equal(cache, fullCache);
    assert.deepEqual(
      body.map((row) => row.id),
      history
        .slice(-count)
        .reverse()
        .map((row) => row.id),
    );
    assert.equal(body[0].stats[0].cs_rating_after, null);
    assert.equal(body[0].stats[0].form_matches, 19);
  }
  const deadlines = [...players.map(() => 12000), ...players.map(() => 6000)];
  assert.equal(signals.length, players.length * 6);
  assert.deepEqual(
    timeout.mock.calls.map((call) => call.arguments[0]),
    [...deadlines, ...deadlines, ...deadlines],
  );
  assert.deepEqual(
    signals,
    timeout.mock.calls.map((call) => call.result),
  );
});

test("a repeated match parameter is rejected before contacting Leetify", async (t) => {
  const fetch = mockLeetify(t, () => Response.json([]));
  assert.deepEqual(await request(matches, { match: [id, id] }), {
    status: 400,
    cache: "no-store",
    body: { error: "Invalid match ID" },
  });
  assert.equal(fetch.mock.callCount(), 0);
});

test("match validation takes precedence over missing provider configuration", async (t) => {
  delete process.env.LEETIFY_API_KEY;
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  assert.deepEqual(await request(matches, { match: "invalid" }), {
    status: 400,
    cache: "no-store",
    body: { error: "Invalid match ID" },
  });
  assert.deepEqual(await request(matches, { match: id }), {
    status: 500,
    cache: "no-store",
    body: { error: "LEETIFY_API_KEY is missing" },
  });
  assert.equal(fetch.mock.callCount(), 0);
});

test("opposing roster players qualify, with short partial caching including leaderboards", async (t) => {
  const profiles = [];
  mockLeetify(t, (steamId, isHistory) => {
    if (!isHistory) {
      profiles.push(steamId);
      return Response.json({});
    }
    if (steamId === first.steamId) return Response.json(history);
    if (steamId === second.steamId) return Response.json([]);
    return Response.json([{ ...history[0], stats: [null] }]);
  });
  const single = await request(matches, { match: id.toUpperCase(), scope: "leaderboards" });
  assert.deepEqual(profiles, [first.steamId]);
  assert.equal(single.status, 200);
  assert.equal(single.cache, "s-maxage=30");
  assert.equal(single.body.id, id);
  assert.equal(single.body.stats[0].form_delta, 10);
  assert.equal(single.body.stats[0].form_matches, 19);
  const feed = await request(matches);
  assert.equal(feed.cache, "s-maxage=30");
  assert.deepEqual(feed.body[0], single.body);
  const leaders = await request(matches, { scope: "leaderboards" });
  assert.equal(leaders.cache, "s-maxage=30");
  assert.equal(leaders.body.length, 20);
  assert.deepEqual(leaders.body[0], {
    id,
    key: id,
    mode: "matchmaking",
    map: "de_train",
    finishedAt: "2026-11-20T12:00:00Z",
    teamScore: undefined,
    stats: history.at(-1).stats.map((row) => ({
      ...row,
      cs_rating_before: null,
      cs_rating_after: null,
      cs_rating_change: null,
      form_delta: null,
      form_matches: undefined,
    })),
  });
});

test("leaderboards exclude malformed histories and distinguish empty success from total failure", async (t) => {
  const malformed = { ...history[0], team_scores: [null, { team_number: 3, score: 13 }] };
  let otherHistoriesAvailable = true;
  mockLeetify(t, (steamId) => {
    if (steamId === first.steamId) return Response.json([malformed]);
    return otherHistoriesAvailable ? Response.json([]) : new Response(null, { status: 503 });
  });

  assert.deepEqual(await request(matches, { scope: "leaderboards" }), {
    status: 200,
    cache: undefined,
    body: [],
  });
  otherHistoriesAvailable = false;
  assert.deepEqual(await request(matches, { scope: "leaderboards" }), {
    status: 502,
    cache: "no-store",
    body: { error: "Could not fetch matches from Leetify" },
  });
});

test("an available solo match and an unknown ID return distinct uncached errors", async (t) => {
  const solo = { ...history.at(-1), stats: [history.at(-1).stats[0]] };
  mockLeetify(t, (steamId, isHistory) => Response.json(isHistory ? [solo] : {}));
  assert.deepEqual(await request(matches, { match: id }), {
    status: 404,
    cache: "no-store",
    body: { error: "Team match not found" },
  });
  assert.deepEqual(await request(matches, { match: id.replace("111", "222") }), {
    status: 404,
    cache: "no-store",
    body: { error: "Match not found in the available history" },
  });
  assert.deepEqual(await request(matches), { status: 200, cache: undefined, body: [] });
});

test("total upstream failure returns 502 for matches and an empty 200 for ratings", async (t) => {
  mockLeetify(t, () => new Response(null, { status: 503 }));
  assert.deepEqual(await request(matches), {
    status: 502,
    cache: "no-store",
    body: { error: "Could not fetch matches from Leetify" },
  });
  assert.deepEqual(await request(ratings), { status: 200, cache: undefined, body: { players: [] } });
});

test("partial ratings keep profile rank, chronological Premier points and a fixed five-match window", async (t) => {
  const recent = [100, 1, null, 3, 0, 4].map((leetify_rating, i) => ({
    id: String(i),
    finished_at: `2026-11-0${i + 1}`,
    outcome: "win",
    map_name: "de_nuke",
    rank_type: 11,
    rank: 12000 + i,
    leetify_rating,
  }));
  mockLeetify(t, (steamId) =>
    steamId === second.steamId
      ? Response.json({
          name: "Other",
          ranks: { premier: 14000 },
          rating: { aim: 0 },
          recent_matches: [{ ...recent[5], rank_type: 10 }, ...recent.toReversed(), { ...recent[5], rank: 0 }],
        })
      : Response.json({ ranks: { premier: "invalid" } }),
  );
  assert.deepEqual(await request(ratings), {
    status: 200,
    cache: undefined,
    body: {
      players: [
        {
          name: second.name,
          steamId: second.steamId,
          currentRating: 14000,
          history: recent.map((row) => ({
            id: row.id,
            date: row.finished_at,
            rating: row.rank,
            outcome: "win",
            mapName: "de_nuke",
          })),
          overview: { aim: 0, utility: null, recentLeetify: 2 },
        },
      ],
    },
  });
});

test("complete ratings are cached even without recent matches", async (t) => {
  mockLeetify(t, () => Response.json({ ranks: { premier: 0 } }));
  assert.deepEqual(await request(ratings), {
    status: 200,
    cache: fullCache,
    body: {
      players: players.map(({ name, steamId }) => ({
        name,
        steamId,
        currentRating: 0,
        history: [],
        overview: { aim: null, utility: null, recentLeetify: null },
      })),
    },
  });
});
