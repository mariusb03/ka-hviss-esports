import assert from "node:assert/strict";
import { test } from "node:test";
import player from "../api/player.ts";
import matches from "../api/matches.ts";
import ratings from "../api/ratings.ts";
import { cacheFeed } from "../server/http/cacheFeed.ts";
import { withLeetify } from "../server/http/leetify.ts";
import { sendMatchResponse } from "../server/http/matches.ts";
import { players } from "../shared/players.ts";

const query = { steamId: players[0].steamId };
const noStore = {
  "Vercel-CDN-Cache-Control": "no-store",
  "CDN-Cache-Control": "no-store",
  "Cache-Control": "no-store",
};

function fixture(t, configured = true) {
  const original = process.env;
  process.env = configured ? { LEETIFY_API_KEY: "fixture" } : {};
  t.after(() => {
    process.env = original;
  });
  return t.mock.method(console, "error", () => {});
}

function response() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json(body) {
      return { status: this.code, body, headers: this.headers };
    },
  };
}

test("player maps transport failures and deadlines to distinct uncacheable responses", async (t) => {
  const log = fixture(t);
  let failure = new TypeError("internal transport details");
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("/matches?")) throw failure;
    return Response.json({});
  });
  assert.deepEqual(await player({ query }, response()), {
    status: 502,
    headers: noStore,
    body: { error: "Could not load player matches" },
  });
  failure = new DOMException("deadline details", "TimeoutError");
  assert.deepEqual(await player({ query }, response()), {
    status: 504,
    headers: noStore,
    body: { error: "Upstream request timed out" },
  });
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [
      ["Player data provider failed", "network", "rawMatches"],
      ["Player data provider failed", "timeout", "rawMatches"],
    ],
  );
});

test("invalid raw JSON and invalid typed histories both return 502 without leaking the payload", async (t) => {
  fixture(t);
  let upstream = () => new Response("{ invalid JSON");
  t.mock.method(globalThis, "fetch", async (url) => (url.includes("/matches?") ? upstream() : Response.json({})));
  const expected = { status: 502, headers: noStore, body: { error: "Invalid upstream response" } };
  assert.deepEqual(await player({ query }, response()), expected);
  upstream = () => Response.json([{ id: "bad", stats: [null] }]);
  assert.deepEqual(await player({ query: { ...query, view: "report" } }, response()), expected);
});

test("a leaderboard projection error is uncacheable and remains an unexpected 500", async (t) => {
  const log = fixture(t);
  const reply = response();
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const result = await withLeetify(reply, async () =>
    sendMatchResponse(reply, {
      kind: "leaderboards",
      availableHistories: 1,
      count: 1,
      rows() {
        assert.deepEqual(reply.headers, {});
        throw new Error("private diagnostic");
      },
    }),
  );
  assert.deepEqual(result, { status: 500, headers: noStore, body: { error: "Something went wrong" } });
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [["Unexpected player data request failure"]],
  );
  assert.equal(fetch.mock.callCount(), 0);
});

test("the HTTP error boundary overwrites previously set cache policies", async (t) => {
  fixture(t);
  const reply = response();
  const result = await withLeetify(reply, async () => {
    cacheFeed(reply);
    reply.setHeader("CDN-Cache-Control", "s-maxage=45");
    reply.setHeader("Cache-Control", "public, max-age=45");
    throw new TypeError("unexpected serializer failure");
  });
  assert.deepEqual(result, { status: 500, headers: noStore, body: { error: "Something went wrong" } });
});

test("matches and ratings reject missing configuration before any fetch, with every cache disabled", async (t) => {
  fixture(t, false);
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  for (const handler of [matches, ratings]) {
    assert.deepEqual(await handler({ query: {} }, response()), {
      status: 500,
      headers: noStore,
      body: { error: "LEETIFY_API_KEY is missing" },
    });
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("typed player history passes through HTTP retry dates and sanitizes unexpected body failures", async (t) => {
  const log = fixture(t);
  const retry = "Wed, 16 Dec 2026 12:00:00 GMT";
  let reply = new Response("sensitive upstream error", { status: 429, headers: { "Retry-After": retry } });
  t.mock.method(globalThis, "fetch", async (url) => (url.includes("/matches?") ? reply : Response.json({})));
  const req = { query: { ...query, view: "comparison" } };
  assert.deepEqual(await player(req, response()), {
    status: 429,
    headers: { ...noStore, "Retry-After": retry },
    body: { error: "Could not load player matches" },
  });
  reply = {
    ok: true,
    async json() {
      throw new Error("private reader detail");
    },
  };
  assert.deepEqual(await player(req, response()), {
    status: 500,
    headers: noStore,
    body: { error: "Something went wrong" },
  });
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [["Player data provider failed", "http", "matches", 429], ["Unexpected player data request failure"]],
  );
});

test("total history failure is uncacheable, while one usable history keeps direct lookups short-lived", async (t) => {
  fixture(t);
  const id = "1caf6f22-9dba-41d4-867c-62b629f80922";
  const match = {
    id,
    data_source: "matchmaking",
    finished_at: "2026-12-14",
    stats: players.slice(0, 2).map((p) => ({ steam64_id: p.steamId })),
  };
  let available = false;
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    if (available && url.pathname.endsWith("/matches") && url.searchParams.get("steam64_id") === query.steamId)
      return Response.json([match]);
    return new Response(null, { status: 503 });
  });
  const req = { query: { match: id.toUpperCase(), scope: "leaderboards" } };
  assert.deepEqual(await matches(req, response()), {
    status: 502,
    headers: noStore,
    body: { error: "Could not fetch matches from Leetify" },
  });
  available = true;
  const result = await matches(req, response());
  assert.equal(result.status, 200);
  assert.deepEqual(result.headers, { "Vercel-CDN-Cache-Control": "s-maxage=30", "X-Nupix-Partial": "1" });
  assert.equal(result.body.id, id);
  assert.deepEqual(
    result.body.stats.map((p) => [p.steam64_id, p.cs_rating_after]),
    match.stats.map((p) => [p.steam64_id, null]),
  );
});
