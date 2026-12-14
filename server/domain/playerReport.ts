import { scoreForTeam } from "../../shared/match-scores.ts";
import type { Match } from "./match/matchTypes.ts";
import { chronologicalPremierMatches, type ProfileMatch } from "./rating/premierRating.ts";

export type PlayerProfile = {
  name: string;
  steam64_id: string;
  ranks: {
    leetify: number | null;
    premier: number | null;
    faceit: number | null;
    faceit_elo: number | null;
  };
  rating?: { aim?: number | null; positioning?: number | null; utility?: number | null };
  stats?: { accuracy_head?: number | null; reaction_time_ms?: number | null; spray_accuracy?: number | null };
  recent_matches: ProfileMatch[];
};

export type PlayerApiResponse = {
  profile: PlayerProfile;
  matches: Match[];
};

export type RatingChange = { value: number | null; available: boolean };

export function getPlayerStats(match: Match, steamId: string) {
  return match.stats.find((stats) => stats.steam64_id === steamId);
}

export function getMatchResult(match: Match, steamId: string) {
  const stats = getPlayerStats(match, steamId);
  const score = stats ? scoreForTeam(match.team_scores, stats.initial_team_number) : null;
  if (!score) return { result: "UNKNOWN", playerScore: null, opponentScore: null } as const;
  const { own: playerScore, opponent: opponentScore } = score;
  const result = playerScore > opponentScore ? "WIN" : playerScore < opponentScore ? "LOSS" : "DRAW";
  return { result, playerScore, opponentScore };
}

export function getRatingChange(
  history: ProfileMatch[],
  currentRating: number | null,
  days: number,
  now = Date.now(),
): RatingChange {
  if (currentRating === null || !Number.isFinite(currentRating)) return { value: null, available: false };
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  const baseline = chronologicalPremierMatches(history).findLast(
    (match) => Date.parse(match.finished_at) <= cutoff,
  );
  return baseline ? { value: currentRating - baseline.rank, available: true } : { value: null, available: false };
}
