import type { VercelResponse } from "@vercel/node";

export function cacheFeed(res: VercelResponse, partial = false) {
  res.setHeader("Vercel-CDN-Cache-Control", partial ? "s-maxage=30" : "s-maxage=180, stale-while-revalidate=60");
}
