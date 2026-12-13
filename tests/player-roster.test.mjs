import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import playerHandler from "../api/player.ts";
import ratingsHandler from "../api/ratings.ts";
import { players } from "../shared/players.ts";
import { players as frontendPlayers } from "../src/data/players.ts";

beforeEach((t) => {
  const previousKey = process.env.LEETIFY_API_KEY;
  process.env.LEETIFY_API_KEY = "fixture";
  t.after(() => {
    if (previousKey === undefined) delete process.env.LEETIFY_API_KEY;
    else process.env.LEETIFY_API_KEY = previousKey;
  });
});

function responseWithStatus(expectedStatus) {
  return {
    setHeader() {},
    status(code) {
      assert.equal(code, expectedStatus);
      return this;
    },
    json(body) {
      return body;
    },
  };
}

test("ratings returns the frontend roster in roster order", async (t) => {
  assert.equal(frontendPlayers, players);
  assert.equal(new Set(players.map(({ steamId }) => steamId)).size, players.length);
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    requests.push(new URL(input).searchParams.get("steam64_id"));
    return Response.json({});
  });

  const body = await ratingsHandler({}, responseWithStatus(200));
  assert.deepEqual(
    requests,
    players.map(({ steamId }) => steamId),
  );
  assert.deepEqual(
    body.players.map(({ name, steamId }) => ({ name, steamId })),
    players.map(({ name, steamId }) => ({ name, steamId })),
  );
});

test("player profiles accept roster IDs and reject an ID outside the roster", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    requests.push(new URL(input));
    return Response.json({});
  });

  assert.deepEqual(await playerHandler({ query: { steamId: "0" } }, responseWithStatus(400)), {
    error: "Invalid player",
  });
  assert.deepEqual(requests, []);

  for (const { steamId } of players) {
    const body = await playerHandler({ query: { steamId } }, responseWithStatus(200));
    assert.deepEqual(body, { profile: {}, matches: {} });
  }
  assert.deepEqual(
    requests.map((url) => [url.pathname, url.searchParams.get("steam64_id")]),
    players.flatMap(({ steamId }) => [
      ["/v3/profile", steamId],
      ["/v3/profile/matches", steamId],
    ]),
  );
});
