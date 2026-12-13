import type { Match, PlayerStats } from "./matchTypes.ts";

export function rosterStats(match: Match, playerIds: ReadonlySet<string>) {
  return match.stats.filter((player) => playerIds.has(player.steam64_id));
}

export function teamMatchesNewestFirst(matches: Iterable<Match>, playerIds: ReadonlySet<string>) {
  // Eligibility counts roster rows across both sides. Score orientation is stricter.
  return Array.from(matches)
    .filter((match) => rosterStats(match, playerIds).length >= 2)
    .sort((a, b) => new Date(b.finished_at).getTime() - new Date(a.finished_at).getTime());
}

export function leaderboardMapResult(match: Match, roster: PlayerStats[]): [number, number] | undefined {
  if (match.team_scores?.length !== 2) return undefined;
  const [first, second] = match.team_scores;
  const firstCount = roster.filter((player) => player.initial_team_number === first.team_number).length;
  const secondCount = roster.filter((player) => player.initial_team_number === second.team_number).length;
  if (firstCount === secondCount || Math.max(firstCount, secondCount) < 2) return undefined;
  return firstCount > secondCount ? [first.score, second.score] : [second.score, first.score];
}
