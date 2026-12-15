import { test } from "node:test";
import assert from "node:assert/strict";
import { players } from "../shared/players.ts";
import { validPlan, marker } from "../src/data/board.ts";
import { settle, target } from "../src/data/picks.ts";
import { insight, attributes } from "../src/data/season.ts";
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
test("form keeps the ten latest by finish time, newest on the right, without changing feed order", () => {
  const input = Array.from({ length: 12 }, (_, i) => ({
    id: i,
    finished_at: new Date(1000 * i).toISOString(),
  })).reverse();
  input.push({ id: 13, finished_at: "invalid" }, { id: 14, finished_at: "1970-01-01T01:00:20+01:00" });
  assert.deepEqual(
    recentForm(input).map((g) => g.id),
    [3, 4, 5, 6, 7, 8, 9, 10, 11, 14],
  );
  assert.equal(input[0].id, 11);
  assert.deepEqual(recentForm([]), []);
});
