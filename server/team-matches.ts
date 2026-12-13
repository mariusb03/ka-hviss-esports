import { playerIds } from "../shared/players.ts";
import type { PlayerDataProvider } from "./application/ports/PlayerDataProvider.ts";
import { groupMatches, type PlayerResult } from "./domain/match/matchAggregation.ts";
import { findMatchGroup, leaderboardKey } from "./domain/match/matchIdentity.ts";
import { leaderboardMapResult, rosterStats, teamMatchesNewestFirst } from "./domain/match/matchRules.ts";
import type { Match, PlayerHistory } from "./domain/match/matchTypes.ts";
import { buildPersonalForm } from "./domain/rating/personalForm.ts";
import { buildRatingMap } from "./domain/rating/premierRating.ts";

export function leaderboardRow(match: Match) {
  const roster = rosterStats(match, playerIds);
  return {
    id: match.id,
    key: leaderboardKey(match),
    finishedAt: match.finished_at,
    mode: match.data_source,
    map: match.map_name,
    teamScore: leaderboardMapResult(match, roster),
    stats: roster,
  };
}

export async function loadTeamMatches(
  client: Pick<PlayerDataProvider, "profile">,
  histories: PlayerHistory[],
  id?: string,
  leaderboards = false,
) {
  const group = id ? findMatchGroup(histories, id) : undefined;
  if (id && !group) return undefined;
  const selected = group?.histories ?? histories;
  const enriched = await Promise.all(
    selected.map(async (history): Promise<PlayerResult> => {
      if (leaderboards && !id) return { ...history, ratings: new Map(), form: new Map() };
      // A missing Premier rank must never remove a teammate from a match.
      let ratings: PlayerResult["ratings"] = new Map();
      try {
        const profile = await client.profile(history.steamId, 6000);
        ratings = buildRatingMap(profile.recent_matches ?? []);
      } catch {
        // Keep the full history for personal form, even on single-match links.
      }
      return { ...history, ratings, form: buildPersonalForm(history.matches, history.steamId) };
    }),
  );
  const grouped = groupMatches(enriched, group?.key);
  return teamMatchesNewestFirst(grouped.values(), playerIds);
}
