import { validTeamScores } from "../../../shared/match-scores.ts";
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
  const sides = validTeamScores(match.team_scores);
  if (!sides) return undefined;
  const [first, second] = sides;
  const distinct = uniquePlayerRows(roster);
  const firstCount = distinct.filter((player) => player.initial_team_number === first.team_number).length;
  const secondCount = distinct.filter((player) => player.initial_team_number === second.team_number).length;
  if (firstCount === secondCount || Math.max(firstCount, secondCount) < 2) return undefined;
  return firstCount > secondCount ? [first.score, second.score] : [second.score, first.score];
}
