import assert from "node:assert/strict";
import { test } from "node:test";
import { availableRoster } from "../server/application/availableRoster.ts";
import { players } from "../shared/players.ts";

test("roster reads start in parallel and preserve roster order after a rejection", async () => {
  const calls = [];
  const pending = players.map(() => Promise.withResolvers());
  const available = availableRoster((steamId, name) => {
    const { promise } = pending[calls.length];
    calls.push([steamId, name]);
    return promise;
  });
  const roster = players.map(({ steamId, name }) => [steamId, name]);
  assert.deepEqual(calls, roster);

  for (let i = pending.length - 1; i >= 0; i--) {
    if (i === 1) pending[i].reject(new Error("Profile unavailable"));
    else pending[i].resolve(roster[i]);
  }

  assert.deepEqual(
    await available,
    roster.filter((_, i) => i !== 1),
  );
});
