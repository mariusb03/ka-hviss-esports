import { players } from "../shared/players.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { forecast } from "../src/features/matches/forecast.ts";
import { progress } from "../src/data/hub.ts";
const match = { id: "m", finished_at: "2026-12-10T10:00:00Z", data_source: "matchmaking", map_name: "de_nuke" };
const games = Array.from({ length: 5 }, (_, i) => ({
  id: String(i),
  mode: match.data_source,
  map: i === 0 ? "de_nuke" : "de_train",
  finishedAt: "2026-12-01",
  teamScore: i < 3 ? [13, 5] : [7, 13],
}));
test("forecast uses earlier decisive matches only, weights same map and shrinks towards even", () => {
  const g = games[0];
  assert.equal(forecast(games.slice(1), match), null);
  assert.deepEqual(
    forecast(
      [
        ...games,
        { ...g, id: "m" },
        { ...g, previousIds: ["m"] },
        { ...g, finishedAt: "2026-12-09T20:00:00Z" },
        { ...g, finishedAt: "2027-01-01" },
        { ...g, teamScore: [12, 12] },
        { ...g, mode: "other" },
      ],
      match,
    ),
    { win: 57, sample: 5, same: 1 },
  );
});
test("titles advance without changing XP", () => {
  const result = progress(
    Array.from({ length: 55 }, () => ({ stats: [{ steam64_id: players[0].steamId }], teamScore: [13, 1] })),
    players[0].steamId,
  );
  assert.equal(result.xp, 1100);
  assert.equal(result.title, "Anchor");
  assert.equal(result.nextRank[0], 15);
});
