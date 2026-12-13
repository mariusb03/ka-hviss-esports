import type { PlayerDataProvider } from "../../application/ports/PlayerDataProvider.ts";
import type { PlayerProfile } from "../../domain/playerReport.ts";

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
