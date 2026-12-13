import type { VercelRequest, VercelResponse } from "@vercel/node";
import { playerIds } from "../shared/players.ts";
import { getPlayer } from "../server/application/playerService.ts";
import { cacheFeed } from "../server/http/cacheFeed.ts";
import { sendError } from "../server/http/errorResponse.ts";
import { withLeetify } from "../server/http/leetify.ts";

export default function handler(req: VercelRequest, res: VercelResponse) {
  const { steamId, view } = req.query;
  if (typeof steamId !== "string" || !playerIds.has(steamId)) return sendError(res, 400, "Invalid player");
  return withLeetify(res, async (client) => {
    const result = await getPlayer(client, steamId, view === "report" || view === "comparison" ? view : "raw");
    cacheFeed(res);
    return res.status(200).json(result);
  });
}
