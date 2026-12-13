import type { Match } from "./match/matchTypes.ts";
import { isPremierMatch, type ProfileMatch } from "./rating/premierRating.ts";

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
  if (!stats) return { result: "DRAW", playerScore: 0, opponentScore: 0 };
  const playerScore = match.team_scores.find((team) => team.team_number === stats.initial_team_number)?.score ?? 0;
  const opponentScore =
    match.team_scores.find((team) => team.team_number !== stats.initial_team_number)?.score ?? 0;
  const result = playerScore > opponentScore ? "WIN" : playerScore < opponentScore ? "LOSS" : "DRAW";
  return { result, playerScore, opponentScore };
}

export function getRatingChange(
  history: ProfileMatch[],
  currentRating: number | null,
  days: number,
  now = Date.now(),
): RatingChange {
  if (currentRating === null) return { value: null, available: false };
  const cutoff = now - days * 24 * 60 * 60 * 1000;
  let baseline: ProfileMatch | undefined;
  let latest = -Infinity;
  for (const match of history) {
    const timestamp = Date.parse(match.finished_at);
    if (isPremierMatch(match) && timestamp <= cutoff && timestamp >= latest) {
      baseline = match;
      latest = timestamp;
    }
  }
  return baseline ? { value: currentRating - baseline.rank, available: true } : { value: null, available: false };
}
