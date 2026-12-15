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

test("public 5xx and transport errors retry once after exactly 700 ms with a fresh timeout", async (t) => {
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
    [15000, 15000],
  );
  assert.notEqual(fetch.mock.calls[0].arguments[1].signal, fetch.mock.calls[1].arguments[1].signal);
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
