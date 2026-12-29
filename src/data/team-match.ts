import { rosterSides } from "../../shared/match-scores.ts";
import type { MatchInfo } from "./match-info.ts";
import type { ScoreboardPlayer } from "./match-scoreboard.ts";
import { playerIds } from "./players.ts";

export type TeamMatch = MatchInfo<ScoreboardPlayer>;
export const rosterIds = playerIds;
const recentMatches = new Map<string, TeamMatch>();
let recentUntil = 0;
let previewUntil = 0;
// Only the most recent public list in this tab may supply a temporary review.
// This never extends the fresh cache or suppresses a detail request.
export function recentPreview(id: string) {
  return Date.now() < previewUntil ? recentMatches.get(id) : undefined;
}

export function rememberRecentMatches(matches: TeamMatch[], until: number) {
  recentUntil = until;
  previewUntil = Date.now() + 5 * 60_000;
  recentMatches.clear();
  for (const match of matches) recentMatches.set(match.id, match);
}

export function recentMatch(id: string) {
  return Date.now() < recentUntil ? recentMatches.get(id) : undefined;
}

export function matchTeams(match: TeamMatch) {
  const sides = rosterSides(
    match.team_scores,
    match.stats.filter((row) => rosterIds.has(row.steam64_id)),
  );
  if (!sides) return { main: undefined, opponent: undefined, outcome: "Unknown" } as const;
  const [main, opponent] = sides;
  const outcome = main.score > opponent.score ? "Win" : main.score < opponent.score ? "Loss" : "Draw";
  return { main, opponent, outcome } as const;
}

export function matchSummary(match: TeamMatch) {
  const { main, opponent, outcome } = matchTeams(match);
  return { main, outcome, score: main && opponent ? `${main.score}–${opponent.score}` : "—" };
}

export function teamPlayers(match: TeamMatch, team?: number) {
  return match.stats
    .filter((player) => player.initial_team_number === team)
    .sort(
      (a, b) =>
        Number(rosterIds.has(b.steam64_id)) - Number(rosterIds.has(a.steam64_id)) ||
        (b.leetify_rating ?? -Infinity) - (a.leetify_rating ?? -Infinity) ||
        (b.total_kills ?? -Infinity) - (a.total_kills ?? -Infinity),
    );
}
