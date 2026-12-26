import assert from "node:assert/strict";
import { test } from "node:test";
import type { PlayerDataProvider } from "../server/application/ports/PlayerDataProvider.ts";
import { loadTeamMatches } from "../server/application/teamMatches.ts";
import { players } from "../shared/players.ts";

test("team loading needs only profiles and keeps both players when one lookup fails", async () => {
  const [first, second] = players;
  const histories = [first, second].map(({ steamId, name }, index) => ({
    steamId,
    matches: [
      {
        id: `copy-${index}`,
        data_source_match_id: "shared",
        data_source: "matchmaking",
        finished_at: "2026-12-01",
        map_name: "de_nuke",
        team_scores: [],
        stats: [
          {
            steam64_id: steamId,
            name,
            initial_team_number: 2,
            total_kills: 10 + index,
            total_deaths: 10,
            total_assists: 0,
            total_hs_kills: 5,
            kd_ratio: (10 + index) / 10,
            leetify_rating: null,
          },
        ],
      },
    ],
  }));
  const calls: [string, number | undefined][] = [];
  const provider: Pick<PlayerDataProvider, "profile"> = {
    async profile(steamId, timeout) {
      calls.push([steamId, timeout]);
      if (steamId === first.steamId) throw new Error("Profile unavailable");
      return {
        steam64_id: steamId,
        name: second.name,
        ranks: { premier: 14000, leetify: null, faceit: null, faceit_elo: null },
        recent_matches: [{ ...histories[1].matches[0], rank: 14000, rank_type: 11, outcome: "win" }],
      };
    },
  };

  const loaded = await loadTeamMatches(provider, histories, "copy-1");
  assert.ok(loaded);
  assert.equal(loaded.profilesComplete, false);
  const [match] = loaded.matches;
  assert.deepEqual(calls, [
    [first.steamId, 3000],
    [second.steamId, 3000],
  ]);
  assert.equal(match.id, "copy-0");
  assert.deepEqual(
    match.stats.map((row) => [row.steam64_id, row.total_kills, row.cs_rating_after]),
    [
      [first.steamId, 10, null],
      [second.steamId, 11, 14000],
    ],
  );
});
