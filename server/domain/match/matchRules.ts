import { rosterSides } from "../../../shared/match-scores.ts";
import { uniquePlayerRows } from "../../../shared/players.ts";
import type { Match, PlayerStats } from "./matchTypes.ts";

export function rosterStats(match: Match, playerIds: ReadonlySet<string>) {
  return uniquePlayerRows(match.stats.filter((player) => playerIds.has(player.steam64_id)));
}

export function teamMatchesNewestFirst(matches: Iterable<Match>, playerIds: ReadonlySet<string>) {
  // Eligibility counts distinct players across both sides. Score orientation is stricter.
  return Array.from(matches)
    .filter((match) => rosterStats(match, playerIds).length >= 2)
    .sort((a, b) => matchTime(b) - matchTime(a));
}

function matchTime(match: Match) {
  const timestamp = Date.parse(match.finished_at);
  return Number.isFinite(timestamp) ? timestamp : -Infinity;
}

export function leaderboardMapResult(match: Match, roster: PlayerStats[]): [number, number] | undefined {
  const sides = rosterSides(match.team_scores, roster);
  return sides && [sides[0].score, sides[1].score];
}
