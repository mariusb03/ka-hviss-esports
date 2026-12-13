import { players as roster } from "../../shared/players.ts";
import type { RosterRating } from "../../shared/premier.ts";
import { buildPremierHistory } from "../domain/rating/premierRating.ts";
import { availableRoster } from "./availableRoster.ts";
import type { PlayerDataProvider } from "./ports/PlayerDataProvider.ts";

export async function getRosterRatings(
  provider: Pick<PlayerDataProvider, "profile">,
): Promise<{ players: RosterRating[]; complete: boolean }> {
  const players = await availableRoster(async (steamId, name): Promise<RosterRating> => {
    const profile = await provider.profile(steamId);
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
  return { players, complete: players.length === roster.length };
}
