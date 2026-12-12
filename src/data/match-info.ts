export type MatchInfo<PlayerStats> = {
  id: string;
  finished_at: string;
  data_source: string;
  map_name: string;
  team_scores: { team_number: number; score: number }[];
  stats: PlayerStats[];
};
