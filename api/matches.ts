import type {
  VercelRequest,
  VercelResponse,
} from "@vercel/node";

const PLAYERS = [
  {
    name: "Brotato",
    steamId: "76561198285667407",
  },
  {
    name: "Selnes",
    steamId: "76561198815099525",
  },
  {
    name: "Toonga",
    steamId: "76561198170149487",
  },
  {
    name: "Ewan M+cgregor",
    steamId: "76561198176454129",
  },
  {
    name: "Gutta",
    steamId: "76561198297944771",
  },
  {
    name: "PetterJY",
    steamId: "76561198390883769",
  },
  {
    name: "evgiS",
    steamId: "76561198171470569",
  },
  {
    name: "Nøkken",
    steamId: "76561199196096381",
  },
];

const PLAYER_IDS = new Set(
  PLAYERS.map((player) => player.steamId),
);

type TeamScore = {
  team_number: number;
  score: number;
};

type PlayerStats = {
  steam64_id: string;
  name: string;

  initial_team_number: number;

  total_kills: number;
  total_deaths: number;
  total_assists: number;
  total_hs_kills: number;

  kd_ratio: number;
  leetify_rating: number | null;
  form_delta?: number | null;
  form_matches?: number;

  cs_rating_before?: number | null;
  cs_rating_after?: number | null;
  cs_rating_change?: number | null;
};

type LeetifyMatch = {
  id: string;

  finished_at: string;

  data_source: string;
  data_source_match_id: string;

  map_name: string;

  team_scores: TeamScore[];
  stats: PlayerStats[];
};

type ProfileRecentMatch = {
  id: string;
  finished_at: string;

  data_source: string;
  outcome: string;

  rank: number;
  rank_type: number;

  map_name: string;
};

type ProfileResponse = {
  recent_matches?: ProfileRecentMatch[];
};

type PlayerResult = {
  steamId: string;
  matches: LeetifyMatch[];
  form: Map<string, { delta: number; matches: number }>;
  ratings: Map<
    string,
    {
      before: number | null;
      after: number;
      change: number | null;
    }
  >;
};

export function buildPersonalForm(matches: LeetifyMatch[], steamId: string) {
  const historyByMode = new Map<string, number[]>();
  const form = new Map<string, { delta: number; matches: number }>();
  const seen = new Set<string>();
  const ordered = matches.filter(match => Number.isFinite(Date.parse(match.finished_at)))
    .sort((a, b) => Date.parse(a.finished_at) - Date.parse(b.finished_at));
  for (const match of ordered) {
    const key = match.data_source_match_id || match.id;
    if (seen.has(key)) continue;
    seen.add(key);
    const score = match.stats.find(player => player.steam64_id === steamId)?.leetify_rating;
    if (typeof score !== "number" || !Number.isFinite(score)) continue;
    const history = historyByMode.get(match.data_source) ?? [];
    if (history.length >= 5) {
      form.set(key, { delta: score - history.reduce((sum, rating) => sum + rating, 0) / history.length, matches: history.length });
    }
    history.push(score);
    if (history.length > 20) history.shift();
    historyByMode.set(match.data_source, history);
  }
  return form;
}

function buildRatingMap(
  matches: ProfileRecentMatch[],
) {
  const premierMatches = matches
    .filter(
      (match) =>
        match.rank_type === 11 &&
        match.rank > 0,
    )
    .sort(
      (a, b) =>
        new Date(b.finished_at).getTime() -
        new Date(a.finished_at).getTime(),
    );

  const ratings = new Map<
    string,
    {
      before: number | null;
      after: number;
      change: number | null;
    }
  >();

  premierMatches.forEach(
    (match, index) => {
      const olderMatch =
        premierMatches[index + 1];

      const before =
        olderMatch?.rank ?? null;

      ratings.set(match.id, {
        before,
        after: match.rank,

        change:
          before !== null
            ? match.rank - before
            : null,
      });
    },
  );

  return ratings;
}

function leaderboardMapResult(match: LeetifyMatch, roster: PlayerStats[]) {
  if (match.team_scores?.length !== 2) return undefined;
  const [first, second] = match.team_scores;
  const firstCount = roster.filter(player => player.initial_team_number === first.team_number).length;
  const secondCount = roster.filter(player => player.initial_team_number === second.team_number).length;
  if (firstCount === secondCount || Math.max(firstCount, secondCount) < 2) return undefined;
  return firstCount > secondCount ? [first.score, second.score] : [second.score, first.score];
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  try {
    const leaderboards = req.query?.scope === "leaderboards";
    const requestedMatch = req.query?.match;
    if (requestedMatch !== undefined && (typeof requestedMatch !== "string" ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(requestedMatch))) {
      return res.status(400).json({ error: "Invalid match ID" });
    }
    const matchId = requestedMatch?.toLowerCase();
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

    const histories = await Promise.allSettled(PLAYERS.map(async player => {
      const response = await fetch(
        `https://api-public.cs-prod.leetify.com/v3/profile/matches?steam64_id=${player.steamId}`,
        { headers },
      );
      if (!response.ok) throw new Error(`Could not fetch matches for ${player.name}`);
      const matches: unknown = await response.json();
      if (!Array.isArray(matches)) throw new Error(`Invalid match history for ${player.name}`);
      return { steamId: player.steamId, matches: matches as LeetifyMatch[] };
    }));
    const available = histories.flatMap(result => result.status === "fulfilled" ? [result.value] : []);

    if (!available.length) {
      return res.status(502).json({
        error:
          "Could not fetch matches from Leetify",
      });
    }

    const matchKey = matchId && available.flatMap(result => result.matches).find(match => match.id === matchId);
    const groupKey = matchKey && (matchKey.data_source_match_id || matchKey.id);
    if (matchId && !groupKey) {
      return res.status(404).json({ error: "Match not found in the available history" });
    }
    const selectedHistories = groupKey ? available.filter(({ matches }) =>
      matches.some(match => (match.data_source_match_id || match.id) === groupKey)) : available;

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
      return { steamId, matches: groupKey ? matches.filter(match => (match.data_source_match_id || match.id) === groupKey) : matches,
        ratings, form: !matchId && leaderboards ? new Map() : buildPersonalForm(matches, steamId) };
    }));

    /*
     * Attach each player's CS Rating
     * data to their stats before merging
     * duplicate matches.
     */
    const enrichedMatches =
      successfulResults.flatMap(
        (result) =>
          result.matches.map(
            (match) => ({
              ...match,

              stats: match.stats.map(
                (stats) => {
                  const rating = stats.steam64_id === result.steamId
                    ? result.ratings.get(match.id)
                    : undefined;
                  const form = stats.steam64_id === result.steamId
                    ? result.form.get(match.data_source_match_id || match.id)
                    : undefined;

                  return {
                    ...stats,

                    cs_rating_before:
                      rating?.before ??
                      null,

                    cs_rating_after:
                      rating?.after ??
                      null,

                    cs_rating_change:
                      rating?.change ??
                      null,
                    form_delta: form?.delta ?? null,
                    form_matches: form?.matches,
                  };
                },
              ),
            }),
          ),
      );

    const groupedMatches =
      new Map<string, LeetifyMatch>();

    for (const match of enrichedMatches) {
      const key =
        match.data_source_match_id ||
        match.id;

      const existing =
        groupedMatches.get(key);

      if (!existing) {
        groupedMatches.set(key, {
          ...match,
          stats: [...match.stats],
        });

        continue;
      }

      for (const stats of match.stats) {
        const existingStats =
          existing.stats.find(
            (existingPlayer) =>
              existingPlayer.steam64_id ===
              stats.steam64_id,
          );

        if (!existingStats) {
          existing.stats.push(stats);

          continue;
        }

        /*
         * Preserve rating information
         * if one copy contains it.
         */
        if (
          existingStats.cs_rating_after ==
            null &&
          stats.cs_rating_after != null
        ) {
          existingStats.cs_rating_before =
            stats.cs_rating_before;

          existingStats.cs_rating_after =
            stats.cs_rating_after;

          existingStats.cs_rating_change =
            stats.cs_rating_change;
        }
        if (existingStats.form_delta == null && stats.form_delta != null) {
          existingStats.form_delta = stats.form_delta;
          existingStats.form_matches = stats.form_matches;
        }
      }
    }

    const teamMatches = Array.from(
      groupedMatches.values(),
    )
      .filter((match) => {
        const rosterPlayers =
          match.stats.filter((stats) =>
            PLAYER_IDS.has(
              stats.steam64_id,
            ),
          );

        return (
          rosterPlayers.length >= 2
        );
      })
      .sort(
        (a, b) =>
          new Date(
            b.finished_at,
          ).getTime() -
          new Date(
            a.finished_at,
          ).getTime(),
      );

    const cache = available.length < PLAYERS.length
      ? "s-maxage=30" : "s-maxage=180, stale-while-revalidate=60";
    if (groupKey) {
      const match = teamMatches[0];
      if (!match) return res.status(404).json({ error: "Team match not found" });
      res.setHeader("Vercel-CDN-Cache-Control", cache);
      return res.status(200).json(match);
    }

    const result = leaderboards ? teamMatches.map(match => {
      const roster = match.stats.filter(player => PLAYER_IDS.has(player.steam64_id));
      return {
        id: match.id,
        key: match.data_source_match_id ? `${match.data_source}:${match.data_source_match_id}` : match.id,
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
