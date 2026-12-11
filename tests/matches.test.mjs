import assert from "node:assert/strict";
import { test } from "node:test";
import handler from "../api/matches.ts";

test("a shared match keeps each player's own Premier rating", async (t) => {
  const first = "76561198285667407";
  const second = "76561198815099525";
  const third = "76561198170149487";
  const ratings = new Map([[first, 12000], [second, 15000]]);
  const match = {
    id: "shared",
    finished_at: "2026-09-15T12:00:00Z",
    stats: [first, second, third].map(steam64_id => ({ steam64_id })),
  };
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    const id = url.searchParams.get("steam64_id");
    const rank = ratings.get(id);
    if (rank === undefined) return new Response(null, { status: 404 });
    if (url.pathname.endsWith("/matches")) return Response.json([match]);
    return Response.json({ rating: { aim: id === first ? 82 : 70, utility: id === first ? 61 : 75 }, recent_matches: [
      { ...match, rank_type: 11, rank },
      { id: "older", finished_at: "2026-09-14T12:00:00Z", rank_type: 11, rank: rank - 100 },
    ] });
  });
  const previousKey = process.env.LEETIFY_API_KEY;
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    if (previousKey === undefined) delete process.env.LEETIFY_API_KEY;
    else process.env.LEETIFY_API_KEY = previousKey;
  });
  const response = {
    setHeader() {},
    status(code) { assert.equal(code, 200); return this; },
    json(body) { return body; },
  };
  const matches = await handler({}, response);
  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].stats.map(row => [
    row.steam64_id, row.cs_rating_before, row.cs_rating_after, row.cs_rating_change,
  ]), [
    [first, 11900, 12000, 100],
    [second, 14900, 15000, 100],
    [third, null, null, null],
  ]);
  assert.deepEqual(matches[0].stats.map(row => [
    row.profile_aim_rating, row.profile_utility_rating,
  ]), [[82, 61], [70, 75], [null, null]]);
});
