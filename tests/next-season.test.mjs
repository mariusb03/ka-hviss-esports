import { test } from "node:test";
import assert from "node:assert/strict";
import { players } from "../shared/players.ts";
import { validPlan, marker } from "../src/data/board.ts";
import { settle, target } from "../src/data/picks.ts";
import { insight, attributes, sessionTrend } from "../src/data/season.ts";
import team from "../api/team.ts";
const id = players[0].steamId;
test("tactical paths interpolate and reject hostile or out-of-range input", () => {
  const plan = {
    title: "A",
    map: "de_mirage",
    lower: false,
    dots: [
      [100, 200, 10, id],
      [200, 200, 20, id],
    ],
  };
  assert(validPlan(plan));
  assert.deepEqual(marker(plan.dots, id, 15), [150, 200, 15, id]);
  assert(!validPlan({ ...plan, map: "constructor" }));
  assert(!validPlan({ ...plan, lower: true }));
  assert(!validPlan({ ...plan, dots: [[0, 0, 121, id]] }));
});
test("tickets exclude earlier games and score ties without inventing missing ADR", () => {
  const g = {
    finishedAt: "2026-12-01T02:00:00Z",
    teamScore: [13, 8],
    stats: players.slice(0, 2).map((p) => ({ steam64_id: p.steamId, total_kills: 15 })),
  };
  assert.equal(target([g, { finishedAt: "2026-12-01T00:30:00Z" }], "2026-12-01T00:00:00Z"), g);
  assert.deepEqual(settle(g, ["true", id, id, "21", id, "false"], id), [
    true,
    true,
    undefined,
    true,
    true,
    undefined,
  ]);
  assert.equal(attributes([], id, {}).overall, null);
});
test("lab counts living allies and enemy eliminations only", () => {
  const m = {
    players: [{ side: "CT" }, { side: "CT" }, { side: "T" }],
    frames: [[0, [0, 0, 0, 0], [1, 3, 4, 0]]],
    deaths: [
      { victim: 1, attacker: 0, seconds: 1 },
      { victim: 2, attacker: 0, seconds: 2 },
      { victim: 0, seconds: 3 },
    ],
    bomb: { ms: 1500 },
  };
  assert.equal(insight(m, 1).distance, 5);
  assert.deepEqual(insight(m, 0), {
    distance: undefined,
    kills: 1,
    clutch: 1,
    after: 1,
    spent: undefined,
    time: 2750,
  });
});
test("room rejects forged sessions before storage access", async () => {
  const env = {
    SUPABASE_URL: "https://example.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "test",
    NUPIX_SESSION_SECRET: "a".repeat(32),
  };
  const old = { ...process.env };
  Object.assign(process.env, env);
  try {
    let code;
    await team(
      { method: "POST", cookies: { "__Host-nupix": id + ".9999999999999." + "b".repeat(64) } },
      {
        setHeader() {},
        status(v) {
          code = v;
          return this;
        },
        json() {},
      },
    );
    assert.equal(code, 403);
  } finally {
    for (const key in env)
      if (old[key] == null) delete process.env[key];
      else process.env[key] = old[key];
  }
});

import { recentForm } from "../src/data/dashboard.ts";
test("form keeps the ten latest by finish time, newest on the left, without changing feed order", () => {
  const input = Array.from({ length: 12 }, (_, i) => ({
    id: i,
    finished_at: new Date(1000 * i).toISOString(),
  })).reverse();
  input.push({ id: 13, finished_at: "invalid" }, { id: 14, finished_at: "1970-01-01T01:00:20+01:00" });
  assert.deepEqual(
    recentForm(input).map((g) => g.id),
    [14, 11, 10, 9, 8, 7, 6, 5, 4, 3],
  );
  assert.equal(input[0].id, 11);
  assert.deepEqual(recentForm([]), []);
});

test("prediction settlement uses the first game at the one-hour boundary and leaves absent evidence open", () => {
  const created = "2026-12-14T23:00:00.000Z";
  const game = {
    finishedAt: "2026-12-15T00:00:00.000Z",
    stats: players.slice(0, 2).map((p) => ({ steam64_id: p.steamId, dpr: 0, total_kills: 0 })),
  };
  const early = { ...game, finishedAt: "2026-12-14T23:59:59.999Z" };
  const later = { ...game, finishedAt: "2026-12-15T01:30:00.000Z" };
  assert.equal(target([later, early, game], created), game);
  assert.equal(target([early], created), undefined);
  const ticket = ["false", players[1].steamId, id, "13", id, "false"];
  assert.deepEqual(settle(game, ticket), [undefined, true, true, undefined, undefined, undefined]);
  assert.deepEqual(settle({ ...game, teamScore: [0, 13] }, ticket, players[1].steamId, false), [
    true,
    true,
    true,
    true,
    false,
    true,
  ]);
  assert.deepEqual(settle({ ...game, stats: [] }, ticket), Array(6).fill(undefined));
});

test("session trends include zero ADR, skip missing data and split only after a gap over 90 minutes", () => {
  const game = (time, dpr) => ({ finishedAt: time, stats: [{ steam64_id: id, dpr }] });
  const input = [
    game("2026-12-15T07:30:00.001Z", 50),
    game("2026-12-15T06:00:00Z", 80),
    game("2026-12-15T04:30:00Z", 0),
    game("2026-12-15T03:00:00Z", 60),
    game("2026-12-15T07:00:00Z", null),
    game("invalid", 999),
  ];
  assert.deepEqual(sessionTrend(input, id), { starts: [60, 50], late: [80], hours: [[60, 0], [80, 50], [], []] });
});

test("season cards require five observations, cap scaled attributes and date achievements in chronological order", () => {
  const games = Array.from({ length: 5 }, (_, i) => ({
    id: String(i),
    finishedAt: `2026-12-0${i + 1}`,
    stats: [
      {
        steam64_id: id,
        spray_accuracy: 0.5,
        flash_assist: 5,
        trade_kills_succeed: 0,
        leetify_rating: 0,
        total_hs_kills: 20,
        dpr: 80,
        multi5k: i === 0 ? 2 : 0,
      },
    ],
  })).reverse();
  assert.equal(attributes(games.slice(0, 4), id, {}).overall, null);
  const card = attributes(games, id, {});
  assert.deepEqual(Object.fromEntries(card.items), {
    Spray: 80,
    Utility: 99,
    Impact: 65,
    Teamwork: 40,
    Clutch: null,
    Consistency: 99,
  });
  assert.equal(card.overall, 77);
  assert.equal(card.edition, "Legendary");
  assert.deepEqual(card.dates, [["2026-12-05"], [], ["2026-12-01"], ["2026-12-05"], []]);
});
