import assert from "node:assert/strict";
import { test } from "node:test";
import handler from "../api/matches.ts";

test("a shared match keeps each player's own Premier rating", async (t) => {
  const first = "76561198285667407";
  const second = "76561198815099525";
  const third = "76561198170149487";
  const ratings = new Map([
    [first, 12000],
    [second, 15000],
  ]);
  const match = {
    id: "shared",
    finished_at: "2026-09-15T12:00:00Z",
    data_source: "matchmaking",
    stats: [first, second, third].map((steam64_id) => ({
      steam64_id,
      leetify_rating: steam64_id === first ? 0.03 : -0.06,
      accuracy_enemy_spotted: 0.51,
      he_foes_damage_avg: 12.5,
      flashbang_hit_foe: 5,
    })),
  };
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    const id = url.searchParams.get("steam64_id");
    const rank = ratings.get(id);
    if (rank === undefined) return new Response(null, { status: 404 });
    if (url.pathname.endsWith("/matches"))
      return Response.json([
        match,
        ...Array.from({ length: 6 }, (_, i) => ({
          id: `older-${id}-${i}`,
          finished_at: `2026-09-0${i + 1}T12:00:00Z`,
          data_source: i === 0 ? "faceit" : "matchmaking",
          stats: [{ steam64_id: id, leetify_rating: i === 0 ? 0.9 : 0.01 }],
        })),
      ]);
    return Response.json({
      recent_matches: [
        { ...match, rank_type: 11, rank },
        { id: "older", finished_at: "2026-09-14T12:00:00Z", rank_type: 11, rank: rank - 100 },
      ],
    });
  });
  const previousKey = process.env.LEETIFY_API_KEY;
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    if (previousKey === undefined) delete process.env.LEETIFY_API_KEY;
    else process.env.LEETIFY_API_KEY = previousKey;
  });
  const response = {
    setHeader() {},
    status(code) {
      assert.equal(code, 200);
      return this;
    },
    json(body) {
      return body;
    },
  };
  const matches = await handler({}, response);
  assert.equal(matches.length, 1);
  assert.deepEqual(
    matches[0].stats.map((row) => [
      row.steam64_id,
      row.cs_rating_before,
      row.cs_rating_after,
      row.cs_rating_change,
    ]),
    [
      [first, 11900, 12000, 100],
      [second, 14900, 15000, 100],
      [third, null, null, null],
    ],
  );
  assert.deepEqual(
    matches[0].stats.map((row) => [
      row.accuracy_enemy_spotted,
      row.he_foes_damage_avg,
      row.flashbang_hit_foe,
      row.form_delta == null ? null : Math.round(row.form_delta * 100),
      row.form_matches,
    ]),
    [
      [0.51, 12.5, 5, 2, 5],
      [0.51, 12.5, 5, -7, 5],
      [0.51, 12.5, 5, null, undefined],
    ],
  );
});

test("unavailable rank lookups cannot remove players from a shared match", async (t) => {
  const roster = ["76561198170149487", "76561198390883769", "76561198171470569", "76561199196096381"];
  const match = { id: "anubis", data_source: "matchmaking", finished_at: "2026-12-12T22:44:42Z" };
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    const steam64_id = url.searchParams.get("steam64_id");
    const player = roster.indexOf(steam64_id);
    if (player < 0) return new Response(null, { status: 404 });
    if (url.pathname.endsWith("/matches")) {
      return Response.json([
        {
          ...match,
          stats: [{ steam64_id, initial_team_number: 2, total_kills: 20 - player, leetify_rating: 0.05 }],
        },
        ...Array.from({ length: 5 }, (_, i) => ({
          ...match,
          id: `older-${player}-${i}`,
          finished_at: `2026-12-0${i + 1}T22:00:00Z`,
          stats: [{ steam64_id, leetify_rating: 0.02 }],
        })),
      ]);
    }
    if (player === 2) throw new TypeError("Rank endpoint unreachable");
    if (player === 3) return new Response("invalid JSON");
    return Response.json({ recent_matches: [{ ...match, rank_type: 11, rank: 16000 + player }] });
  });
  const previousKey = process.env.LEETIFY_API_KEY;
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    if (previousKey === undefined) delete process.env.LEETIFY_API_KEY;
    else process.env.LEETIFY_API_KEY = previousKey;
  });
  const headers = new Map();
  const response = {
    setHeader(name, value) {
      headers.set(name, value);
    },
    status(code) {
      assert.equal(code, 200);
      return this;
    },
    json(body) {
      return body;
    },
  };
  const matches = await handler({}, response);
  assert.equal(matches.length, 1);
  assert.deepEqual(
    matches[0].stats.map((row) => [row.steam64_id, row.total_kills, row.cs_rating_after, row.form_matches]),
    roster.map((id, i) => [id, 20 - i, i < 2 ? 16000 + i : null, 5]),
  );
  assert.equal(headers.get("Vercel-CDN-Cache-Control"), "s-maxage=30");
});

test("leaderboards use the full team history while the match feed keeps its recent limit", async (t) => {
  const roster = ["76561198285667407", "76561198815099525"];
  const history = Array.from({ length: 12 }, (_, index) => ({
    id: `match-${index}`,
    data_source: "matchmaking",
    data_source_match_id: `steam-${index}`,
    finished_at: `2026-12-${String(index + 1).padStart(2, "0")}T12:00:00Z`,
    map_name: "de_anubis",
    team_scores: [
      { team_number: 2, score: 11 },
      { team_number: 3, score: 13 },
    ],
    stats: [...roster, "guest"].map((steam64_id, playerIndex) => ({
      steam64_id,
      total_hs_kills: index,
      initial_team_number: index === 10 && playerIndex === 0 ? 2 : 3,
    })),
  }));
  let profileRequests = 0;
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/profile")) {
      profileRequests++;
      return Response.json({});
    }
    return roster.includes(url.searchParams.get("steam64_id"))
      ? Response.json(history)
      : new Response(null, { status: 404 });
  });
  const previousKey = process.env.LEETIFY_API_KEY;
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    if (previousKey === undefined) delete process.env.LEETIFY_API_KEY;
    else process.env.LEETIFY_API_KEY = previousKey;
  });
  const response = {
    setHeader() {},
    status(code) {
      assert.equal(code, 200);
      return this;
    },
    json(body) {
      return body;
    },
  };
  const leaders = await handler({ query: { scope: "leaderboards" } }, response);
  assert.equal(profileRequests, 0);
  assert.equal(leaders.length, 12);
  assert.deepEqual(
    leaders[0].stats.map((row) => row.steam64_id),
    roster,
  );
  assert.equal(leaders[0].key, "matchmaking:steam-11");
  assert.equal(leaders[0].finishedAt, "2026-12-12T12:00:00Z");
  assert.equal(leaders[0].mode, "matchmaking");
  assert.equal(leaders[0].map, "de_anubis");
  assert.deepEqual(leaders[0].teamScore, [13, 11]);
  assert.equal(leaders[1].teamScore, undefined);
  const recent = await handler({}, response);
  assert.equal(recent.length, 9);
  assert.equal(recent[0].stats.length, 3);
});

test("direct reviews find older matches and merge alternate IDs from teammates' histories", async (t) => {
  const first = "76561198285667407";
  const second = "76561198815099525";
  const id = "08ef8491-0c95-4cbb-8ab8-538a38ccc111";
  const alias = "08ef8491-0c95-4cbb-8ab8-538a38ccc123";
  const older = {
    finished_at: "2026-11-10T14:00:00Z",
    data_source: "matchmaking",
    data_source_match_id: "steam-match",
  };
  const recent = Array.from({ length: 24 }, (_, index) => ({
    id: `j-${index}`,
    finished_at: "2026-12-12T10:00:00Z",
    data_source: "matchmaking",
    stats: [first, second].map((steam64_id) => ({ steam64_id })),
  }));
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    const steam64_id = url.searchParams.get("steam64_id");
    if (steam64_id !== first && steam64_id !== second) return new Response(null, { status: 404 });
    if (url.pathname.endsWith("/profile")) return Response.json({});
    return Response.json([
      ...recent,
      { ...older, id: steam64_id === first ? id : alias, stats: [{ steam64_id }] },
    ]);
  });
  const previousKey = process.env.LEETIFY_API_KEY;
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    if (previousKey === undefined) delete process.env.LEETIFY_API_KEY;
    else process.env.LEETIFY_API_KEY = previousKey;
  });
  const response = (expected) => ({
    setHeader() {},
    status(code) {
      assert.equal(code, expected);
      return this;
    },
    json(body) {
      return body;
    },
  });
  const result = await handler({ query: { match: alias } }, response(200));
  assert.equal(result.id, id);
  assert.deepEqual(
    result.stats.map((row) => row.steam64_id),
    [first, second],
  );
  const list = await handler({ query: { limit: "18" } }, response(200));
  assert.equal(
    list.some((match) => match.id === id),
    false,
  );
  await handler({ query: { match: "not-a-uuid" } }, response(400));
  await handler({ query: { match: "08ef8491-0c95-4cbb-8ab8-538a38ccc999" } }, response(404));
});
