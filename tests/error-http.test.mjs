import assert from "node:assert/strict";
import { test } from "node:test";
import player from "../api/player.ts";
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

function fixture(t) {
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    delete process.env.LEETIFY_API_KEY;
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
