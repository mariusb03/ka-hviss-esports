import type { VercelResponse } from "@vercel/node";
import { players } from "../shared/players.ts";
import type { PlayerDataProvider } from "./application/ports/PlayerDataProvider.ts";
import type { PlayerProfile } from "./domain/playerReport.ts";

const base = "https://api-public.cs-prod.leetify.com/v3/profile";

export class LeetifyError extends Error {
  constructor(status: number, retryAfter: string | null, resource: string) {
    super("Could not load player " + resource);
    this.status = status;
    this.retryAfter = retryAfter;
  }
  readonly status: number;
  readonly retryAfter: string | null;
}

export function leetifyClient(apiKey: string): PlayerDataProvider {
  const headers = { Authorization: "Bearer " + apiKey };
  async function request(resource: "profile" | "matches", steamId: string, timeout?: number) {
    const endpoint = resource === "profile" ? base : base + "/matches";
    const response = await fetch(endpoint + "?steam64_id=" + encodeURIComponent(steamId), {
      headers,
      signal: timeout ? AbortSignal.timeout(timeout) : undefined,
    });
    if (!response.ok) throw new LeetifyError(response.status, response.headers.get("Retry-After"), resource);
    return response.json() as Promise<unknown>;
  }
  return {
    async profile(id: string, timeout = 12000) {
      const profile = await request("profile", id, timeout);
      if (!profile || typeof profile !== "object" || Array.isArray(profile)) throw new Error("Invalid profile");
      return profile as PlayerProfile;
    },
    async rawMatches(id: string) {
      return request("matches", id);
    },
    async matches(id: string) {
      const matches = await request("matches", id);
      if (!Array.isArray(matches)) throw new Error("Invalid match history");
      return matches;
    },
  };
}

export type LeetifyClient = PlayerDataProvider;

// One unavailable profile must never erase a teammate’s match history.
export async function availableRoster<T>(read: (steamId: string, name: string) => Promise<T>) {
  const results = await Promise.allSettled(players.map(({ steamId, name }) => read(steamId, name)));
  return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}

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
