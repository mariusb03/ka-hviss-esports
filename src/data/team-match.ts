import { validTeamScores } from "../../shared/match-scores.ts";
import { uniquePlayerRows } from "../../shared/players.ts";
import type { MatchInfo } from "./match-info.ts";
import type { ScoreboardPlayer } from "./match-scoreboard.ts";
import { playerIds } from "./players.ts";

export type TeamMatch = MatchInfo<ScoreboardPlayer>;
export const rosterIds = playerIds;
const recentMatches = new Map<string, TeamMatch>();

export function rememberRecentMatches(matches: TeamMatch[]) {
  recentMatches.clear();
  for (const match of matches) recentMatches.set(match.id, match);
}

export function recentMatch(id: string) {
  return recentMatches.get(id);
}

export function matchTeams(match: TeamMatch) {
  const scores = validTeamScores(match.team_scores);
  if (!scores) return { main: undefined, opponent: undefined, outcome: "Unknown" } as const;
  const roster = uniquePlayerRows(match.stats.filter((player) => rosterIds.has(player.steam64_id)));
  const main = scores.toSorted(
    (a, b) =>
      roster.filter((player) => player.initial_team_number === b.team_number).length -
      roster.filter((player) => player.initial_team_number === a.team_number).length,
  )[0];
  const opponent = scores.find((team) => team.team_number !== main.team_number);
  const outcome =
    !main || !opponent
      ? "Unknown"
      : main.score > opponent.score
        ? "Win"
        : main.score < opponent.score
          ? "Loss"
          : "Draw";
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
