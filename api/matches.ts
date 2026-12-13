import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getTeamMatches } from "../server/application/teamMatches.ts";
import { sendError } from "../server/http/errorResponse.ts";
import { withLeetify } from "../server/http/leetify.ts";
import { matchQuery, parseMatchId, sendMatchResponse } from "../server/http/matches.ts";

export default function handler(req: VercelRequest, res: VercelResponse) {
  const id = parseMatchId(req.query?.match);
  if (id === null) return sendError(res, 400, "Invalid match ID");
  return withLeetify(res, async (client) => {
    const result = await getTeamMatches(client, matchQuery(req.query, id));
    return sendMatchResponse(res, result);
  });
}
