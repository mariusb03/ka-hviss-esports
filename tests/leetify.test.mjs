import assert from "node:assert/strict";
import { test } from "node:test";
import { PlayerDataProviderError } from "../server/application/ports/PlayerDataProviderError.ts";
import { leetifyClient } from "../server/infrastructure/leetify/leetifyClient.ts";

test("raw matches preserve any parsed JSON while typed history rejects invalid records", async (t) => {
  const payload = { extra: { stat: 0 } };
  let body = payload;
  t.mock.method(globalThis, "fetch", async () => Response.json(body));
  const client = leetifyClient("fixture");
  for (const value of [payload, [payload], null, false, 0, "history"]) {
    body = value;
    assert.deepEqual(await client.rawMatches("player"), value);
  }
  for (const invalid of [payload, [payload]]) {
    body = invalid;
    await assert.rejects(client.matches("player"), {
      name: "PlayerDataProviderError",
      failure: { kind: "invalid-payload" },
    });
  }
});

test("profiles retain additional fields and use the default timeout unless overridden", async (t) => {
  const timeout = t.mock.method(AbortSignal, "timeout");
  const signals = [];
  const profile = { ranks: { premier: 0 }, extra: { stat: null } };
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    signals.push(options.signal);
    return Response.json(profile);
  });
  const client = leetifyClient("fixture");
  assert.deepEqual(await client.profile("player"), profile);
  await client.profile("player", 6000);
  assert.deepEqual(
    timeout.mock.calls.map((call) => call.arguments[0]),
    [12000, 6000],
  );
  assert.deepEqual(
    signals,
    timeout.mock.calls.map((call) => call.result),
  );
  await client.profile("player", 0);
  assert.equal(signals.at(-1), undefined);
  assert.equal(timeout.mock.callCount(), 2);
});

test("HTTP failures retain provider metadata and network failures retain their cause", async (t) => {
  const failure = new TypeError("Offline");
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("/matches?")) throw failure;
    return new Response(null, { status: 429, headers: { "Retry-After": "45" } });
  });
  const client = leetifyClient("fixture");
  await assert.rejects(client.profile("player"), (error) => {
    assert.ok(error instanceof PlayerDataProviderError);
    assert.equal(error.message, "Could not load player profile");
    assert.equal(error.operation, "profile");
    assert.deepEqual(error.failure, { kind: "http", status: 429, retryAfter: "45" });
    return true;
  });
  await assert.rejects(client.matches("player"), (error) => {
    assert.ok(error instanceof PlayerDataProviderError);
    assert.deepEqual(error.failure, { kind: "network" });
    assert.equal(error.cause, failure);
    return true;
  });
});

test("profile and match validation retain historical omissions, nulls and extra provider fields", async (t) => {
  const profile = {
    ranks: null,
    rating: { aim: 0, utility: null, future: 11 },
    stats: null,
    recent_matches: [{ id: "old", finished_at: "invalid", rank: null, rank_type: 0 }],
    extra: { stats: [1] },
  };
  const incomplete = {
    id: "not-a-uuid",
    finished_at: "invalid",
    data_source: "matchmaking",
    data_source_match_id: null,
    stats: [{ steam64_id: "player", leetify_rating: null, flashbang_hit_foe: 5 }],
  };
  const complete = {
    ...incomplete,
    map_name: "de_train",
    team_scores: [{ team_number: 2, score: 13 }],
    stats: [{ steam64_id: "player", name: "Player", total_kills: 0, dpr: null, future_stat: 1 }],
    extra: true,
  };
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(url.includes("/matches?") ? [incomplete, complete] : profile),
  );
  const client = leetifyClient("fixture");
  assert.deepEqual(await client.profile("player"), profile);
  assert.deepEqual(await client.matches("player"), [incomplete, complete]);
});

test("typed payloads reject invalid nested fields without returning partial records", async (t) => {
  let body;
  const match = { id: "match", finished_at: "2026-12-01", data_source: "matchmaking", stats: [] };
  const client = leetifyClient("fixture");
  t.mock.method(globalThis, "fetch", async () => Response.json(body));
  for (const invalid of [
    { ranks: [] },
    { ranks: { premier: "12000" } },
    { rating: { aim: true } },
    { stats: "invalid" },
    { recent_matches: [null] },
    { recent_matches: [{ id: 1, finished_at: "date" }] },
  ]) {
    body = invalid;
    await assert.rejects(client.profile("player"), {
      operation: "profile",
      failure: { kind: "invalid-payload" },
    });
  }
  for (const invalid of [
    null,
    { ...match, finished_at: 123 },
    { ...match, stats: {} },
    { ...match, stats: [null] },
    { ...match, stats: [{ name: "No ID" }] },
    { ...match, stats: [{ steam64_id: "player", total_kills: "20" }] },
    { ...match, team_scores: [{ team_number: 2, score: null }] },
  ]) {
    body = [match, invalid];
    await assert.rejects(client.matches("player"), {
      operation: "matches",
      failure: { kind: "invalid-payload" },
    });
  }
});

test("both match methods use a 12-second signal and classify header and body deadline failures", async (t) => {
  const controllers = [];
  const timeout = t.mock.method(AbortSignal, "timeout", () => {
    const controller = new AbortController();
    controllers.push(controller);
    return controller.signal;
  });
  t.mock.method(globalThis, "fetch", async (_url, { signal }) => {
    const controller = controllers.at(-1);
    assert.equal(signal, controller.signal);
    const reason = new DOMException("Timed out", "TimeoutError");
    if (controllers.length === 1) {
      controller.abort(reason);
      throw reason;
    }
    return {
      ok: true,
      async json() {
        controller.abort(reason);
        throw new DOMException("Aborted while consuming response", "AbortError");
      },
    };
  });
  const client = leetifyClient("fixture");
  for (const operation of ["matches", "rawMatches"]) {
    await assert.rejects(client[operation]("player"), { operation, failure: { kind: "timeout" } });
  }
  assert.deepEqual(
    timeout.mock.calls.map((call) => call.arguments[0]),
    [12000, 12000],
  );
});

test("invalid JSON is a payload failure for every operation, including raw history", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("{"));
  const client = leetifyClient("fixture");
  for (const operation of ["profile", "matches", "rawMatches"]) {
    await assert.rejects(client[operation]("player"), (error) => {
      assert.ok(error instanceof PlayerDataProviderError);
      assert.equal(error.operation, operation);
      assert.deepEqual(error.failure, { kind: "invalid-payload" });
      assert.ok(error.cause instanceof SyntaxError);
      return true;
    });
  }
});

test("body interruptions keep the operation and cause without misclassifying an unrelated abort as timeout", async (t) => {
  const offline = new TypeError("connection closed");
  const cancelled = new DOMException("reader cancelled", "AbortError");
  const unexpected = new Error("unexpected reader defect");
  let failure;
  t.mock.method(globalThis, "fetch", async () => ({
    ok: true,
    async json() {
      throw failure;
    },
  }));
  const client = leetifyClient("fixture");
  for (const cause of [offline, cancelled]) {
    failure = cause;
    await assert.rejects(client.profile("player", 0), (error) => {
      assert.ok(error instanceof PlayerDataProviderError);
      assert.equal(error.operation, "profile");
      assert.equal(error.cause, cause);
      assert.deepEqual(error.failure, { kind: "network" });
      assert.equal(error.message, "Could not load player profile");
      return true;
    });
  }
  failure = unexpected;
  await assert.rejects(client.rawMatches("player"), (error) => error === unexpected);
});

test("typed history rejects a malformed nested value anywhere while the raw operation preserves the same record", async (t) => {
  const match = {
    id: "one",
    finished_at: "2026-12-14",
    data_source: "matchmaking",
    stats: [{ steam64_id: "player", dpr: 0 }],
  };
  let history;
  const request = t.mock.method(globalThis, "fetch", async () => Response.json(history));
  const client = leetifyClient("fixture");
  for (const change of [
    { data_source_match_id: 123 },
    { team_scores: [{ team_number: "2", score: 0 }] },
    { stats: [...match.stats, { steam64_id: "teammate", trade_kill_attempts: false }] },
  ]) {
    history = [match, { ...match, id: "two", ...change }];
    await assert.rejects(client.matches("player"), { operation: "matches", failure: { kind: "invalid-payload" } });
    assert.deepEqual(await client.rawMatches("player"), history);
  }
  assert.equal(request.mock.callCount(), 6);
});

test("overlapping provider reads share work only within one operation, deadline and credential", async (t) => {
  const held = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    await held.promise;
    return Response.json(url.includes("/matches?") ? [] : {});
  });
  const a = leetifyClient("fixture-a"),
    b = leetifyClient("fixture-a"),
    c = leetifyClient("fixture-b");
  const work = [
    a.matches("player"),
    b.matches("player", 12000),
    a.matches("player", 7000),
    a.profile("player"),
    b.profile("player"),
    c.matches("player"),
    a.matches("player"),
    a.matches("different"),
  ];
  assert.equal(fetch.mock.callCount(), 5);
  held.resolve();
  assert.deepEqual(await Promise.all(work), [[], [], [], {}, {}, [], [], []]);
  await a.matches("player");
  assert.equal(fetch.mock.callCount(), 6);
});

test("provider failures are evicted before a later explicit retry", async (t) => {
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async () =>
    ++attempts === 1 ? new Response(null, { status: 503 }) : Response.json([]),
  );
  const client = leetifyClient("fixture");
  const failures = await Promise.allSettled([client.matches("id"), client.matches("id")]);
  assert.deepEqual(
    failures.map((r) => r.status),
    ["rejected", "rejected"],
  );
  assert.deepEqual(await client.matches("id"), []);
  assert.equal(attempts, 2);
});
