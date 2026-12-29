import { readJson, readJsonResult } from "./http";
import { useResource } from "./use-resource";
import type { RosterRating } from "./premier";
import { rememberRecentMatches, type TeamMatch } from "./team-match";

export async function loadRatings(signal: AbortSignal) {
  const result = await readJson<{ players: RosterRating[] }>("/api/ratings", signal);
  if (!Array.isArray(result.players) || !result.players.length) throw new Error("Roster ratings unavailable");
  return result.players;
}

export async function loadMatches(signal: AbortSignal) {
  const { data: matches, until, blocked } = await readJsonResult<TeamMatch[]>("/api/matches?limit=18", signal);
  signal.throwIfAborted();
  if (!Array.isArray(matches)) throw new Error("Invalid match list");
  rememberRecentMatches(blocked ? [] : matches, until);
  return matches;
}

export function useMatchFeed(enabled: boolean) {
  return useResource(enabled ? loadMatches : undefined);
}

export type MatchFeed = ReturnType<typeof useMatchFeed>;
