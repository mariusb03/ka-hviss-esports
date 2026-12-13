import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getTeamMatches } from "../server/application/teamMatches.ts";
import { cacheFeed, withLeetify } from "../server/http/leetify.ts";

export { buildPersonalForm } from "../server/domain/rating/personalForm.ts";
const matchId = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export default function handler(req: VercelRequest, res: VercelResponse) {
  const requested = req.query?.match;
  if (requested !== undefined && (typeof requested !== "string" || !matchId.test(requested))) {
    return res.status(400).json({ error: "Invalid match ID" });
  }
  const id = typeof requested === "string" ? requested.toLowerCase() : undefined;
  return withLeetify(res, async (client) => {
    const result = await getTeamMatches(
      client,
      id
        ? { kind: "single", matchId: id }
        : req.query?.scope === "leaderboards"
          ? { kind: "leaderboards" }
          : { kind: "recent", limit: req.query?.limit === "18" ? 18 : 9 },
    );
    switch (result.kind) {
      case "histories-unavailable":
        return res.status(502).json({ error: "Could not fetch matches from Leetify" });
      case "unknown-match":
        return res.status(404).json({ error: "Match not found in the available history" });
      case "ineligible-match":
        return res.status(404).json({ error: "Team match not found" });
      case "leaderboards":
        if (result.count) cacheFeed(res);
        return res.status(200).json(result.rows());
      case "single":
        cacheFeed(res, result.availableHistories);
        return res.status(200).json(result.match);
      case "recent":
        if (result.matches.length) cacheFeed(res, result.availableHistories);
        return res.status(200).json(result.matches);
    }
  });
}
