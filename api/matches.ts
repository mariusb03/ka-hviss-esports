import type { VercelRequest, VercelResponse } from "@vercel/node";
import { availableRoster } from "../server/application/availableRoster.ts";
import { cacheFeed, withLeetify } from "../server/http/leetify.ts";
import { leaderboardRow, loadTeamMatches } from "../server/team-matches.ts";

export { buildPersonalForm } from "../server/domain/rating/personalForm.ts";
const matchId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export default function handler(req: VercelRequest, res: VercelResponse) {
  const requested = req.query?.match;
  if (requested !== undefined && (typeof requested !== "string" || !matchId.test(requested))) {
    return res.status(400).json({ error: "Invalid match ID" });
  }
  const id = typeof requested === "string" ? requested.toLowerCase() : undefined;
  return withLeetify(res, async (client) => {
    const histories = await availableRoster(async (steamId) => ({
      steamId,
      matches: await client.matches(steamId),
    }));
    if (!histories.length) return res.status(502).json({ error: "Could not fetch matches from Leetify" });

    const leaderboards = !requested && req.query?.scope === "leaderboards";
    const matches = await loadTeamMatches(client, histories, id, leaderboards);
    if (!matches) return res.status(404).json({ error: "Match not found in the available history" });
    if (leaderboards) {
      if (matches.length) cacheFeed(res);
      return res.status(200).json(matches.map(leaderboardRow));
    }
    if (requested && !matches.length) return res.status(404).json({ error: "Team match not found" });
    if (matches.length) cacheFeed(res, histories.length);
    const limit = req.query?.limit === "18" ? 18 : 9;
    return res.status(200).json(requested ? matches[0] : matches.slice(0, limit));
  });
}
