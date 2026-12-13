import type {
  VercelRequest,
  VercelResponse,
} from "@vercel/node";

import { players as roster } from "../shared/players.ts";
import { buildPremierHistory, type ProfileMatch } from "../server/domain/rating/premierRating.ts";

type ProfileResponse = {
  name: string;
  steam64_id: string;

  ranks?: {
    premier?: number | null;
  };

  rating?: {
    aim?: number | null;
    utility?: number | null;
  };

  recent_matches?: ProfileMatch[];
};

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  try {
    const apiKey =
      process.env.LEETIFY_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "LEETIFY_API_KEY is missing",
      });
    }

    const results =
      await Promise.allSettled(
        roster.map(async (player) => {
          const response = await fetch(
            `https://api-public.cs-prod.leetify.com/v3/profile?steam64_id=${player.steamId}`,
            {
              headers: {
                Authorization: `Bearer ${apiKey}`,
              },
            },
          );

          if (!response.ok) {
            throw new Error(
              `Could not fetch ${player.name}`,
            );
          }

          const profile =
            (await response.json()) as ProfileResponse;

          const { history, recentLeetify } = buildPremierHistory(profile.recent_matches ?? []);

          return {
            name: player.name,
            steamId: player.steamId,
            currentRating:
              profile.ranks?.premier ?? null,
            history,
            overview: {
              aim: profile.rating?.aim ?? null,
              utility: profile.rating?.utility ?? null,
              recentLeetify,
            },
          };
        }),
      );

    const players = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);

    if (players.length === roster.length) {
      res.setHeader("Vercel-CDN-Cache-Control", "s-maxage=180, stale-while-revalidate=60");
    }
    return res.status(200).json({
      players,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  }
}
