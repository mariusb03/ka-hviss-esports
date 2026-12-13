import type { VercelRequest, VercelResponse } from "@vercel/node";
import { playerIds } from "../shared/players.ts";
import { cacheFeed, withLeetify } from "../server/http/leetify.ts";
import { comparison, playerReport } from "../server/player.ts";

export default function handler(req: VercelRequest, res: VercelResponse) {
  const { steamId, view } = req.query;
  if (typeof steamId !== "string" || !playerIds.has(steamId))
    return res.status(400).json({ error: "Invalid player" });
  return withLeetify(res, async (client) => {
    if (view !== "report" && view !== "comparison") {
      const [profile, matches] = await Promise.all([client.profile(steamId), client.rawMatches(steamId)]);
      cacheFeed(res);
      return res.status(200).json({ profile, matches });
    }
    const [profile, matches] = await Promise.all([client.profile(steamId), client.matches(steamId)]);
    const data = { profile, matches };
    const result = view === "report" ? playerReport(data, steamId) : comparison(data, steamId);
    cacheFeed(res);
    return res.status(200).json(result);
  });
}
