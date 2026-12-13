import type { VercelResponse } from "@vercel/node";
import { players } from "../../shared/players.ts";
import type { PlayerDataProvider } from "../application/ports/PlayerDataProvider.ts";
import { leetifyClient, LeetifyError } from "../infrastructure/leetify/leetifyClient.ts";

export function cacheFeed(res: VercelResponse, count = players.length) {
  res.setHeader(
    "Vercel-CDN-Cache-Control",
    count < players.length ? "s-maxage=30" : "s-maxage=180, stale-while-revalidate=60",
  );
}

export async function withLeetify(res: VercelResponse, run: (client: PlayerDataProvider) => Promise<unknown>) {
  const key = process.env.LEETIFY_API_KEY;
  if (!key) return res.status(500).json({ error: "LEETIFY_API_KEY is missing" });
  try {
    return await run(leetifyClient(key));
  } catch (error) {
    if (error instanceof LeetifyError) {
      if (error.retryAfter) res.setHeader("Retry-After", error.retryAfter);
      return res.status(error.status).json({ error: error.message });
    }
    console.error("Leetify request failed", error instanceof Error ? error.name : "Unknown");
    return res.status(500).json({ error: "Something went wrong" });
  }
}
