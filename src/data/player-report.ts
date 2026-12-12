import type { MatchInfo } from "./match-info";

export type PlayerStats = {
  steam64_id: string;
  name: string;
  initial_team_number: number;
  total_kills: number;
  total_deaths: number;
  total_assists: number;
  total_hs_kills: number;
  kd_ratio: number;
  leetify_rating: number | null;
  total_damage?: number | null;
  rounds_count?: number | null;
  dpr?: number;
  trade_kill_opportunities?: number | null;
  trade_kill_attempts?: number | null;
  trade_kills_succeed?: number | null;
  flash_assist?: number | null;
  utility_on_death_avg?: number | null;
};

type Match = MatchInfo<PlayerStats>;
type ProfileRecentMatch = {
  id: string;
  finished_at: string;
  data_source: string;
  outcome: "win" | "loss" | "tie";
  rank: number;
  rank_type: number;
  map_name: string;
  leetify_rating: number;
  score: [number, number];
};

export type PlayerApiResponse = {
  profile: {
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
    recent_matches: ProfileRecentMatch[];
  };
  matches: Match[];
};

export type RatingChange = { value: number | null; available: boolean };

export function getPlayerStats(match: Match, steamId: string) {
  return match.stats.find(stats => stats.steam64_id === steamId);
}

export function getMatchResult(match: Match, steamId: string) {
  const stats = getPlayerStats(match, steamId);
  if (!stats) return { result: "DRAW", playerScore: 0, opponentScore: 0 };
  const playerScore = match.team_scores.find(team => team.team_number === stats.initial_team_number)?.score ?? 0;
  const opponentScore = match.team_scores.find(team => team.team_number !== stats.initial_team_number)?.score ?? 0;
  const result = playerScore > opponentScore ? "WIN" : playerScore < opponentScore ? "LOSS" : "DRAW";
  return { result, playerScore, opponentScore };
}

export function getRatingChange(history: ProfileRecentMatch[], currentRating: number | null, days: number): RatingChange {
  if (currentRating === null) return { value: null, available: false };
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  const baseline = history
    .filter(match => match.rank_type === 11 && match.rank > 0 && Date.parse(match.finished_at) <= cutoff)
    .sort((a, b) => Date.parse(a.finished_at) - Date.parse(b.finished_at)).at(-1);
  return baseline ? { value: currentRating - baseline.rank, available: true } : { value: null, available: false };
}
