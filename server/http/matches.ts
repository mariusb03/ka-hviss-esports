import type { VercelRequest, VercelResponse } from "@vercel/node";
import { players } from "../../shared/players.ts";
import type { TeamMatchQuery, TeamMatchResult } from "../application/teamMatches.ts";
import { cacheFeed } from "./cacheFeed.ts";
import { sendError } from "./errorResponse.ts";

const matchIdPattern = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

// An absent parameter is undefined. An invalid supplied parameter is null.
export function parseMatchId(value: VercelRequest["query"][string] | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !matchIdPattern.test(value)) return null;
  return value.toLowerCase();
}

export function matchQuery(query: VercelRequest["query"] | undefined, id?: string): TeamMatchQuery {
  if (id !== undefined) return { kind: "single", matchId: id };
  if (query?.scope === "leaderboards") return { kind: "leaderboards" };
  return { kind: "recent", limit: query?.limit === "18" ? 18 : 9 };
}

export function sendMatchResponse(res: VercelResponse, result: TeamMatchResult): VercelResponse {
  switch (result.kind) {
    case "histories-unavailable":
      return sendError(res, 502, "Could not fetch matches from Leetify");
    case "unknown-match":
      return sendError(res, 404, "Match not found in the available history");
    case "ineligible-match":
      return sendError(res, 404, "Team match not found");
    case "leaderboards": {
      const rows = result.rows();
      if (result.availableHistories < players.length) res.setHeader("X-Nupix-History", "partial");
      if (result.count) cacheFeed(res, result.availableHistories < players.length);
      return res.status(200).json(rows);
    }
    case "single":
    case "recent": {
      const partial = result.availableHistories < players.length || !result.profilesComplete;
      if (partial) res.setHeader("X-Nupix-Partial", "1");
      if (result.kind === "single" || result.matches.length) cacheFeed(res, partial);
      return res.status(200).json(result.kind === "single" ? result.match : result.matches);
    }
  }
}
