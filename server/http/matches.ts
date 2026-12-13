import type { VercelRequest, VercelResponse } from "@vercel/node";
import type { TeamMatchQuery, TeamMatchResult } from "../application/teamMatches.ts";
import { cacheFeed } from "./cacheFeed.ts";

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
      return res.status(502).json({ error: "Could not fetch matches from Leetify" });
    case "unknown-match":
      return res.status(404).json({ error: "Match not found in the available history" });
    case "ineligible-match":
      return res.status(404).json({ error: "Team match not found" });
    case "leaderboards":
      // Projection can throw after the headers have been set.
      if (result.count) cacheFeed(res);
      return res.status(200).json(result.rows());
    case "single":
      cacheFeed(res, result.availableHistories);
      return res.status(200).json(result.match);
    case "recent":
      if (result.matches.length) cacheFeed(res, result.availableHistories);
      return res.status(200).json(result.matches);
  }
}
