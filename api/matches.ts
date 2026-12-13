import type {
  VercelRequest,
  VercelResponse,
} from "@vercel/node";

import { playerIds, players } from "../shared/players.ts";
import { groupMatches, type PlayerResult } from "../server/domain/match/matchAggregation.ts";
import { findMatchGroup, leaderboardKey } from "../server/domain/match/matchIdentity.ts";
import { leaderboardMapResult, rosterStats, teamMatchesNewestFirst } from "../server/domain/match/matchRules.ts";
import type { Match } from "../server/domain/match/matchTypes.ts";
import { buildPersonalForm } from "../server/domain/rating/personalForm.ts";
import { buildRatingMap, type ProfileMatch } from "../server/domain/rating/premierRating.ts";

export { buildPersonalForm };

type ProfileResponse = {
  recent_matches?: ProfileMatch[];
};

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  try {
    const leaderboards = req.query?.scope === "leaderboards";
    const requestedMatch = req.query?.match;
    let matchId: string | undefined;
    if (requestedMatch !== undefined) {
      if (typeof requestedMatch !== "string" ||
        !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestedMatch)) {
        return res.status(400).json({ error: "Invalid match ID" });
      }
      matchId = requestedMatch.toLowerCase();
    }
    const apiKey =
      process.env.LEETIFY_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error:
          "LEETIFY_API_KEY is missing",
      });
    }

    const headers = {
      Authorization: `Bearer ${apiKey}`,
    };

    const histories = await Promise.allSettled(players.map(async player => {
      const response = await fetch(
        `https://api-public.cs-prod.leetify.com/v3/profile/matches?steam64_id=${player.steamId}`,
        { headers },
      );
      if (!response.ok) throw new Error(`Could not fetch matches for ${player.name}`);
      const matches: unknown = await response.json();
      if (!Array.isArray(matches)) throw new Error(`Invalid match history for ${player.name}`);
      return { steamId: player.steamId, matches: matches as Match[] };
    }));
    const available = histories.flatMap(result => result.status === "fulfilled" ? [result.value] : []);

    if (!available.length) {
      return res.status(502).json({
        error:
          "Could not fetch matches from Leetify",
      });
    }

    const group = matchId ? findMatchGroup(available, matchId) : undefined;
    if (matchId && !group) {
      return res.status(404).json({ error: "Match not found in the available history" });
    }
    const selectedHistories = group?.histories ?? available;

    // Fetch match history first. Rank is optional and must never remove a player’s match rows.
    const successfulResults = await Promise.all(selectedHistories.map(async ({ steamId, matches }): Promise<PlayerResult> => {
      let ratings: PlayerResult["ratings"] = new Map();
      if (matchId || !leaderboards) {
        try {
          const response = await fetch(
            `https://api-public.cs-prod.leetify.com/v3/profile?steam64_id=${steamId}`,
            { headers, signal: AbortSignal.timeout(6_000) },
          );
          if (response.ok) {
            const profile = (await response.json()) as ProfileResponse;
            ratings = buildRatingMap(profile.recent_matches ?? []);
          }
        } catch {
          // The match and personal form are still available.
        }
      }
      return {
        steamId,
        matches,
        ratings,
        form: !matchId && leaderboards ? new Map() : buildPersonalForm(matches, steamId),
      };
    }));

    const grouped = groupMatches(successfulResults, group?.key);
    const teamMatches = teamMatchesNewestFirst(grouped.values(), playerIds);

    const cache = available.length < players.length
      ? "s-maxage=30" : "s-maxage=180, stale-while-revalidate=60";
    if (group) {
      const match = teamMatches[0];
      if (!match) return res.status(404).json({ error: "Team match not found" });
      res.setHeader("Vercel-CDN-Cache-Control", cache);
      return res.status(200).json(match);
    }

    const result = leaderboards ? teamMatches.map(match => {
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
    }) : teamMatches.slice(0, req.query?.limit === "18" ? 18 : 9);
    if (result.length > 0) {
      res.setHeader("Vercel-CDN-Cache-Control", leaderboards ? "s-maxage=180, stale-while-revalidate=60" : cache);
    }
    return res
      .status(200)
      .json(result);
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  }
}
