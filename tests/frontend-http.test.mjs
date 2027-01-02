import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";
import test from "node:test";
import { HttpError, readJson } from "../src/data/http.ts";
import { HttpError as LegacyHttpError, readJson as legacyReadJson } from "../src/data/use-resource.ts";
import { playerQuery } from "../src/features/players/player-query.ts";

const signal = () => new AbortController().signal;

test("public JSON reads cache by exact URL for 45 seconds and keep the legacy exports", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  const fetch = t.mock.method(globalThis, "fetch", async (url) => Response.json({ url, at: Date.now() }));
  const report = playerQuery("76561198285667407", "report");
  const compare = playerQuery("76561198285667407", "comparison");
  const other = playerQuery("76561198815099525", "report");
  assert.equal(report, "/api/player?steamId=76561198285667407&view=report");
  assert.equal(compare, "/api/player?steamId=76561198285667407&view=comparison");
  assert.equal(other, "/api/player?steamId=76561198815099525&view=report");
  assert.equal(LegacyHttpError, HttpError);
  assert.equal(legacyReadJson, readJson);
  const first = await readJson(report, signal());
  await readJson(compare, signal());
  await readJson(other, signal());
  t.mock.timers.tick(44999);
  assert.equal(await readJson(report, signal()), first);
  assert.equal(fetch.mock.callCount(), 3);
  t.mock.timers.tick(1);
  assert.deepEqual(await readJson(report, signal()), { url: report, at: 45000 });
  assert.equal(fetch.mock.callCount(), 4);
});

test("the forty-entry cache evicts the oldest insertion even if it was just read", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url) => Response.json({ url }));
  const url = (i) => "/api/matches?cache-capacity=" + i;
  for (let i = 0; i < 40; i++) await readJson(url(i), signal());
  await readJson(url(0), signal());
  await readJson(url(40), signal());
  await readJson(url(1), signal());
  await readJson(url(0), signal());
  assert.equal(fetch.mock.callCount(), 42);
  assert.equal(fetch.mock.calls.at(-1).arguments[0], url(0));
});

test("client errors expose HttpError and non-public reads receive neither retries nor cache entries", async (t) => {
  const input = signal();
  const fetch = t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("client-error")
      ? new Response(null, { status: 429 })
      : url === "/demo-failure.json"
        ? new Response(null, { status: 503 })
        : Response.json({ enabled: false }),
  );
  await assert.rejects(readJson("/api/player?client-error", input), {
    name: "Error",
    status: 429,
    message: "HTTP 429",
  });
  await assert.rejects(
    readJson("/demo-failure.json", input),
    (error) => error instanceof HttpError && error.status === 503,
  );
  assert.equal(fetch.mock.calls[1].arguments[1].signal, input);
  await readJson("/api/team", input);
  await readJson("/api/team", input);
  assert.deepEqual(
    fetch.mock.calls.map((call) => call.arguments[0]),
    ["/api/player?client-error", "/demo-failure.json", "/api/team", "/api/team"],
  );
});

test("public 5xx and transport errors retry once after exactly 700 ms under one deadline", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const timeout = t.mock.method(AbortSignal, "timeout", () => signal());
  let attempt = 0;
  const fetch = t.mock.method(globalThis, "fetch", async () => {
    if (++attempt === 1) return new Response(null, { status: 502 });
    throw new TypeError("network");
  });
  const pending = assert.rejects(readJson("/api/ratings?retry-once", signal()), /network/);
  await settle();
  t.mock.timers.tick(699);
  assert.equal(fetch.mock.callCount(), 1);
  t.mock.timers.tick(1);
  await pending;
  assert.equal(fetch.mock.callCount(), 2);
  assert.deepEqual(
    timeout.mock.calls.map((call) => call.arguments[0]),
    [15000],
  );
  assert.equal(fetch.mock.calls[0].arguments[1].signal, fetch.mock.calls[1].arguments[1].signal);
});

test("aborting during retry delay prevents a resend and aborting a cached read prevents delivery", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const fetch = t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("abort-retry") ? new Response(null, { status: 503 }) : Response.json({ ok: true }),
  );
  const request = new AbortController();
  const reason = new DOMException("Viewer navigated away", "AbortError");
  const pending = assert.rejects(readJson("/api/matches?abort-retry", request.signal), reason);
  await settle();
  request.abort(reason);
  assert.equal(fetch.mock.calls[0].arguments[1].signal.reason, reason);
  t.mock.timers.tick(700);
  await pending;
  const url = "/api/matches?abort-cache";
  await readJson(url, signal());
  await assert.rejects(readJson(url, request.signal), reason);
  assert.equal(fetch.mock.callCount(), 2);
});

test("readers share one pending request and a single cancellation cannot interrupt other readers", async (t) => {
  const gate = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, "fetch", async () => gate.promise);
  const url = "/api/player?shared-read";
  const left = new AbortController();
  const one = assert.rejects(readJson(url, left.signal), { name: "AbortError" });
  const two = readJson(url, signal());
  left.abort();
  await one;
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(fetch.mock.calls[0].arguments[1].signal.aborted, false);
  gate.resolve(Response.json({ value: 42 }));
  assert.deepEqual(await two, { value: 42 });
  assert.deepEqual(await readJson(url, signal()), { value: 42 });
  assert.equal(fetch.mock.callCount(), 1);
});

test("final cancellation stops shared work and a stale response cannot replace its successor", async (t) => {
  const gate = Promise.withResolvers();
  let attempts = 0;
  const url = "/api/player?cancel-last";
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    ++attempts === 1 ? gate.promise : Response.json("new"),
  );
  const readers = [new AbortController(), new AbortController()];
  const cancelled = readers.map((c) => assert.rejects(readJson(url, c.signal), { name: "AbortError" }));
  readers.forEach((c) => c.abort());
  await Promise.all(cancelled);
  assert.equal(fetch.mock.calls[0].arguments[1].signal.aborted, true);
  assert.equal(await readJson(url, signal()), "new");
  gate.resolve(Response.json("stale"));
  await settle();
  assert.equal(await readJson(url, signal()), "new");
  assert.equal(attempts, 2);
});

test("one deadline interrupts a retried body read without a third attempt or poisoned cache", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const timer = new AbortController();
  const deadlines = t.mock.method(AbortSignal, "timeout", () => timer.signal);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (_url, { signal }) => {
    calls++;
    if (calls === 1) return new Response(null, { status: 502 });
    if (calls === 2)
      return {
        ok: true,
        json: () => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
      };
    return Response.json("fresh");
  });
  const url = "/api/player?body-budget";
  const rejected = assert.rejects(readJson(url, signal()), { name: "TimeoutError" });
  await settle();
  t.mock.timers.tick(700);
  await settle();
  assert.equal(calls, 2);
  timer.abort(new DOMException("deadline", "TimeoutError"));
  await rejected;
  assert.equal(deadlines.mock.callCount(), 1);
  deadlines.mock.restore();
  assert.equal(await readJson(url, signal()), "fresh");
});

test("slow failures, gateway timeouts, retry instructions and bad JSON never trigger automatic replays", async (t) => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("slow")) {
      now += 11000;
      return new Response(null, { status: 502 });
    }
    if (url.endsWith("busy")) return new Response(null, { status: 503, headers: { "Retry-After": "10" } });
    if (url.endsWith("bad")) return new Response("{");
    return new Response(null, { status: 504 });
  });
  for (const reason of ["slow", "busy", "bad", "timeout"])
    await assert.rejects(readJson("/api/matches?" + reason, signal()));
  assert.equal(fetch.mock.callCount(), 4);
});

test("partial, empty and no-store responses are immediately recoverable and complete history is reused", async (t) => {
  const { historyUrl, invalidateHistory, readJsonResult } = await import("../src/data/http.ts");
  const deadlines = t.mock.method(AbortSignal, "timeout");
  const responses = [
    Response.json([{ id: "partial" }], { headers: { "X-Nupix-History": "partial" } }),
    Response.json([{ id: "private" }], { headers: { "Cache-Control": "private, no-store" } }),
    Response.json([]),
    Response.json([{ id: "complete" }]),
  ];
  const fetch = t.mock.method(globalThis, "fetch", async () => responses.shift());
  const first = await readJsonResult(historyUrl, signal());
  assert.equal(first.partial, true);
  assert.equal(first.until, 0);
  assert.equal((await readJsonResult(historyUrl, signal())).blocked, true);
  assert.deepEqual(await readJson(historyUrl, signal()), []);
  assert.deepEqual(await readJson(historyUrl, signal()), [{ id: "complete" }]);
  assert.deepEqual(await readJson(historyUrl, signal()), [{ id: "complete" }]);
  assert.equal(fetch.mock.callCount(), 4);
  assert.deepEqual(
    deadlines.mock.calls.map((c) => c.arguments[0]),
    [8000, 8000, 8000, 8000],
  );
  responses.push(Response.json([{ id: "updated" }]));
  invalidateHistory();
  assert.deepEqual(await readJson(historyUrl, signal()), [{ id: "updated" }]);
  assert.equal(fetch.mock.callCount(), 5);
});

test("invalid feeds do not mask an immediate recovery", async (t) => {
  const values = [{}, [{ id: "valid" }], { players: [] }, { players: [{ name: "valid" }] }];
  t.mock.method(globalThis, "fetch", async () => Response.json(values.shift()));
  for (const url of ["/api/matches?limit=18", "/api/ratings"]) {
    await readJson(url, signal());
    const valid = values[0];
    assert.deepEqual(await readJson(url, signal()), valid);
  }
});
