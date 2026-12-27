import test from "node:test";
import assert from "node:assert/strict";
import { recapPeriods } from "../src/data/recap-periods.ts";
test("recaps separate Premier windows from UTC months and join sessions across midnight", () => {
  const games = ["2026-01-21T21:30Z", "2026-01-22T00:31Z", "2026-01-21T23:00Z", "2026-01-21T23:05Z"].map(
    (finishedAt, i) => ({ finishedAt, mode: i === 3 ? "faceit" : "matchmaking", i }),
  );
  const periods = recapPeriods(games);
  const ids = (key) => periods.get(key)?.map((g) => g.i);
  assert.deepEqual(ids("2026-01"), [1, 3, 2, 0]);
  assert.deepEqual(ids("Premier S4"), [1, 2]);
  assert.deepEqual(ids("Session ending 2026-01-22 00:31"), [1, 3, 2, 0]);
  assert.equal(recapPeriods(games.slice(0, 3)).get("Session ending 2026-01-22 00:31").length, 1);
  assert.equal(recapPeriods([]).size, 0);
});
