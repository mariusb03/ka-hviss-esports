import type { TeamScore } from "../../../shared/match-scores.ts";

// Keep the feed's field names so extra provider statistics survive aggregation.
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
  form_delta?: number | null;
  form_matches?: number;
  cs_rating_before?: number | null;
  cs_rating_after?: number | null;
  cs_rating_change?: number | null;
};

export type Match = {
  id: string;
  finished_at: string;
  data_source: string;
  data_source_match_id?: string;
  map_name: string;
  team_scores?: TeamScore[];
  stats: PlayerStats[];
};

export type PlayerHistory = {
  steamId: string;
  matches: Match[];
};
