import type { TeamScore } from "../../shared/match-scores.ts";

export type MatchInfo<PlayerStats> = {
  id: string;
  finished_at: string;
  data_source: string;
  map_name: string;
  team_scores?: TeamScore[];
  stats: PlayerStats[];
};
