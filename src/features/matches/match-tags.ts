import { matchTeams, rosterIds, type TeamMatch } from "../../data/team-match.ts";
import type { ReviewRound } from "../../data/match-review.ts";

export const tags = [
  "Close game",
  "Overtime",
  "Comeback",
  "Lost lead",
  "Dominant win",
  "Upset",
  "Full squad",
] as const;

export function matchTags(match: TeamMatch, rounds: readonly ReviewRound[] = [], chance?: number) {
  const { main, opponent, outcome } = matchTeams(match);
  const result: string[] = [];
  if (!main || !opponent) return result;
  const difference = main.score - opponent.score;
  if (Math.abs(difference) <= 2) result.push("Close game");
  if (main.score + opponent.score > 24 && match.data_source.startsWith("matchmaking")) result.push("Overtime");
  if (difference >= 9) result.push("Dominant win");
  if (outcome === "Win" && chance != null && chance <= 35) result.push("Upset");
  const team = new Set(
    match.stats
      .filter((p) => p.initial_team_number === main.team_number && rosterIds.has(p.steam64_id))
      .map((p) => p.steam64_id),
  );
  if (team.size === 5) result.push("Full squad");
  if (rounds.length === main.score + opponent.score && rounds.every((r, i) => r.winner && r.number === i + 1)) {
    let lead = 0;
    const leads = rounds.map((r) => (lead += r.winner === "main" ? 1 : -1));
    if (lead === difference && outcome === "Win" && Math.min(...leads) <= -5) result.push("Comeback");
    if (lead === difference && outcome === "Loss" && Math.max(...leads) >= 5) result.push("Lost lead");
  }
  return result;
}
