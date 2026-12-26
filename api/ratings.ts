import type { VercelRequest, VercelResponse } from "@vercel/node";
import { getRosterRatings } from "../server/application/ratingService.ts";
import { cacheFeed } from "../server/http/cacheFeed.ts";
import { withLeetify } from "../server/http/leetify.ts";

export default function handler(_req: VercelRequest, res: VercelResponse) {
  return withLeetify(res, async (client) => {
    const { players, complete } = await getRosterRatings(client);
    if (complete) cacheFeed(res);
    else res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ players });
  });
}
