import assert from "node:assert/strict";
import { test } from "node:test";
import { leetifyClient, LeetifyError } from "../server/infrastructure/leetify/leetifyClient.ts";

test("raw matches preserve non-array JSON while typed history checks only the outer array", async (t) => {
  const payload = { extra: { stat: 0 } };
  let body = payload;
  t.mock.method(globalThis, "fetch", async () => Response.json(body));
  const client = leetifyClient("fixture");
  assert.deepEqual(await client.rawMatches("player"), payload);
  await assert.rejects(client.matches("player"), /Invalid match history/);
  body = [payload];
  assert.deepEqual(await client.matches("player"), [payload]);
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
});

test("HTTP failures retain provider metadata, transport errors pass through unchanged", async (t) => {
  const failure = new TypeError("Offline");
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("/matches?")) throw failure;
    return new Response(null, { status: 429, headers: { "Retry-After": "45" } });
  });
  const client = leetifyClient("fixture");
  await assert.rejects(client.profile("player"), (error) => {
    assert.ok(error instanceof LeetifyError);
    assert.equal(error.message, "Could not load player profile");
    assert.equal(error.status, 429);
    assert.equal(error.retryAfter, "45");
    return true;
  });
  await assert.rejects(client.matches("player"), (error) => error === failure);
});
