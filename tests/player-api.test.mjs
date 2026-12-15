import assert from "node:assert/strict";
import test from "node:test";
import player from "../api/player.ts";
import ratings from "../api/ratings.ts";
import { players } from "../src/data/players.ts";
import { playerReport } from "../server/application/playerService.ts";

const steamId = players[0].steamId;
const finished_at = "2026-12-12T15:00:00Z";
const profile = {
  ranks: { premier: 11000 },
  rating: { aim: 63, utility: 55 },
  recent_matches: [
    { id: "last", rank_type: 11, rank: 11000, finished_at, leetify_rating: 0.1 },
    { id: "other", rank_type: 10, rank: 12000, finished_at },
    { id: "old", rank_type: 11, rank: 10000, finished_at: "2026-12-09T15:00:00Z", leetify_rating: 0 },
  ],
  recent_teammates: ["extra"],
};
const matches = [
  {
    id: "last",
    finished_at,
    map_name: "de_nuke",
    data_source: "matchmaking",
    team_scores: [
      { team_number: 2, score: 13 },
      { team_number: 3, score: 11 },
    ],
    stats: [
      {
        steam64_id: steamId,
        initial_team_number: 2,
        total_kills: 20,
        total_deaths: 10,
        total_hs_kills: 5,
        leetify_rating: 0,
        dpr: 81,
        ignored: "extra",
      },
      { steam64_id: "guest", total_kills: 90 },
    ],
  },
];

const noStoreHeaders = {
  "Cache-Control": "no-store",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
};

function fixture(t, request) {
  const before = process.env.LEETIFY_API_KEY;
  process.env.LEETIFY_API_KEY = "test-only";
  t.after(() => {
    if (before === undefined) delete process.env.LEETIFY_API_KEY;
    else process.env.LEETIFY_API_KEY = before;
  });
  t.mock.method(
    globalThis,
    "fetch",
    request ??
      (async (url, options) => {
        assert.equal(options.headers.Authorization, "Bearer test-only");
        return Response.json(url.includes("/matches?") ? matches : profile);
      }),
  );
}

function response(code = 200) {
  return {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(value) {
      assert.equal(value, code);
      return this;
    },
    json(body) {
      return body;
    },
  };
}

test("reports use the player's own stats, keep zero ratings and compare older Premier ranks", () => {
  const result = playerReport({ profile, matches }, steamId, Date.parse("2026-12-13T12:00:00Z"));
  assert.equal(result.changes[0].value, 1000);
  assert.equal(result.changes[1].available, false);
  assert.equal(result.peakRating, 11000);
  assert.equal(result.mapPerformance.size, 1);
  assert.deepEqual(result.summary, { kd: 2, hsPercentage: 25, leetifyRating: 0, damagePerRound: 81 });
  assert.equal(result.detailedMatches[0].result, "WIN");
  assert.deepEqual(result.detailedMatches[0].ratingData, { before: 10000, after: 11000, change: 1000 });
});

test("report limits recent games while comparison retains the entire pairing history", async (t) => {
  const history = Array.from({ length: 32 }, (_, index) => ({ ...matches[0], id: String(index) }));
  fixture(t, async (url) => Response.json(url.includes("/matches?") ? history : profile));
  const load = (view) => player({ query: { steamId, view } }, response());
  const report = await load("report");
  const pair = await load("comparison");
  assert.equal(report.detailedMatches.length, 10);
  assert.equal(report.mapPerformance.size, 30);
  assert.equal(pair.matches.length, 32);
  assert.equal(pair.matches[0].stats.length, 1);
  assert.equal(pair.premier.recent[0].change, 1000);
  assert.ok(!JSON.stringify([report, pair]).includes("extra"));
  assert.deepEqual(await load(undefined), { profile, matches: history });
});

test("unknown and repeated player views return the complete raw response", async (t) => {
  const rawMatches = { extra: [0, null] };
  fixture(t, async (url) => Response.json(url.includes("/matches?") ? rawMatches : profile));

  for (const view of ["unknown", ["report", "comparison"]]) {
    const reply = response();
    assert.deepEqual(await player({ query: { steamId, view } }, reply), { profile, matches: rawMatches });
    assert.equal(reply.headers["Vercel-CDN-Cache-Control"], "s-maxage=180, stale-while-revalidate=60");
  }
});

test("all roster IDs share the same ratings and player allowlist", async (t) => {
  fixture(t);
  const reply = response();
  const result = await ratings({}, reply);
  assert.deepEqual(
    result.players.map((p) => p.steamId),
    players.map((p) => p.steamId),
  );
  assert.equal(result.players[0].overview.recentLeetify, 0.05);
  assert.deepEqual(
    result.players[0].history.map((p) => p.rating),
    [10000, 11000],
  );
  assert.ok(reply.headers["Vercel-CDN-Cache-Control"]);
  for (const p of players) await player({ query: { steamId: p.steamId } }, response());
});

test("invalid requests never call Leetify and rate limits keep Retry-After", async (t) => {
  let count = 0;
  fixture(t, async () => {
    count++;
    return new Response(null, { status: 429, headers: { "Retry-After": "30" } });
  });
  t.mock.method(console, "error", () => {});
  for (const id of ["bad", [steamId], undefined]) {
    const invalid = response(400);
    await player({ query: { steamId: id } }, invalid);
    assert.deepEqual(invalid.headers, noStoreHeaders);
  }
  assert.equal(count, 0);
  const reply = response(429);
  assert.deepEqual(await player({ query: { steamId } }, reply), { error: "Could not load player profile" });
  assert.deepEqual(reply.headers, { ...noStoreHeaders, "Retry-After": "30" });
});

test("a missing API key returns an uncached 500 without contacting Leetify", async (t) => {
  delete process.env.LEETIFY_API_KEY;
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const reply = response(500);
  assert.deepEqual(await player({ query: { steamId } }, reply), { error: "LEETIFY_API_KEY is missing" });
  assert.deepEqual(reply.headers, noStoreHeaders);
  assert.equal(fetch.mock.callCount(), 0);
});

test("invalid upstream profiles return 502 and log only category and operation", async (t) => {
  fixture(t, async () => Response.json([]));
  const log = t.mock.method(console, "error", () => {});
  const reply = response(502);
  assert.deepEqual(await player({ query: { steamId } }, reply), { error: "Invalid upstream response" });
  assert.deepEqual(reply.headers, noStoreHeaders);
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [["Player data provider failed", "invalid-payload", "profile"]],
  );
});

test("report JSON preserves explicit unknown scores and comparison keeps only the requested player's line", async (t) => {
  const base = matches[0];
  const history = [
    { ...base, id: "incomplete", team_scores: undefined },
    { ...base, id: "unassigned", stats: [{ ...base.stats[0], initial_team_number: 9 }] },
    {
      ...base,
      id: "zero",
      team_scores: [
        { team_number: 3, score: 13 },
        { team_number: 2, score: 0 },
      ],
    },
    { ...base, id: "guest-only", stats: base.stats.slice(1) },
  ];
  fixture(t, async (url) =>
    Response.json(url.includes("/matches?") ? history : { ranks: null, recent_matches: null }),
  );
  const load = async (view) => {
    const res = response();
    const data = await player({ query: { steamId, view } }, res);
    assert.equal(res.headers["Vercel-CDN-Cache-Control"], "s-maxage=180, stale-while-revalidate=60");
    return JSON.parse(JSON.stringify(data));
  };
  const report = await load("report");
  assert.deepEqual(
    report.detailedMatches.map((m) => [m.id, m.result, m.playerScore, m.opponentScore]),
    [
      ["incomplete", "UNKNOWN", null, null],
      ["unassigned", "UNKNOWN", null, null],
      ["zero", "LOSS", 0, 13],
    ],
  );
  assert.equal(report.currentRating, null);
  assert.equal(report.peakRating, null);
  assert.equal(report.mapPerformance.size, 1);
  const comparison = await load("comparison");
  assert.deepEqual(comparison.maps, report.mapPerformance);
  assert.deepEqual(comparison.premier, {
    currentRating: null,
    history: [],
    recent: [],
    recentRating: null,
    ratingChange: null,
  });
  assert.deepEqual(
    comparison.matches.map((m) => [m.id, m.stats.map((row) => row.steam64_id)]),
    [
      ["incomplete", [steamId]],
      ["unassigned", [steamId]],
      ["zero", [steamId]],
    ],
  );
  assert.equal("team_scores" in comparison.matches[0], false);
});
