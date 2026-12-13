import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getTeamMatches } from "../server/application/teamMatches.ts";
import { withLeetify } from "../server/http/leetify.ts";
import { matchQuery, parseMatchId, sendMatchResponse } from "../server/http/matches.ts";

export default function handler(req: VercelRequest, res: VercelResponse) {
  const id = parseMatchId(req.query?.match);
  if (id === null) return res.status(400).json({ error: "Invalid match ID" });
  return withLeetify(res, async (client) => {
    const result = await getTeamMatches(client, matchQuery(req.query, id));
    return sendMatchResponse(res, result);
  });
}
