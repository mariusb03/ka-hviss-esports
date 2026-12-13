import type { VercelRequest, VercelResponse } from "@vercel/node";
import { players as roster } from "../shared/players.ts";
import { buildPremierHistory } from "../server/domain/rating/premierRating.ts";
import type { RosterRating } from "../shared/premier.ts";
import { availableRoster } from "../server/application/availableRoster.ts";
import { cacheFeed, withLeetify } from "../server/http/leetify.ts";

export default function handler(_req: VercelRequest, res: VercelResponse) {
  return withLeetify(res, async (client) => {
    const players = await availableRoster(async (steamId, name): Promise<RosterRating> => {
      const profile = await client.profile(steamId);
      const { history, recentLeetify } = buildPremierHistory(profile.recent_matches ?? []);
      return {
        name,
        steamId,
        history,
        currentRating: profile.ranks?.premier ?? null,
        overview: {
          aim: profile.rating?.aim ?? null,
          utility: profile.rating?.utility ?? null,
          recentLeetify,
        },
      };
    });
    if (players.length === roster.length) cacheFeed(res);
    return res.status(200).json({ players });
  });
}
