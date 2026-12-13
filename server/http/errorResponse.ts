import type { VercelResponse } from "@vercel/node";

export function sendError(res: VercelResponse, status: number, error: string): VercelResponse {
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json({ error });
}
