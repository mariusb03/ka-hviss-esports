import type { VercelResponse } from "@vercel/node";
import { players } from "../../shared/players.ts";

export function cacheFeed(res: VercelResponse, count = players.length) {
  res.setHeader(
    "Vercel-CDN-Cache-Control",
    count < players.length ? "s-maxage=30" : "s-maxage=180, stale-while-revalidate=60",
  );
}
