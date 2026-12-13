export type ProfileMatch = {
  id: string;
  finished_at: string;
  outcome: string;
  rank: number;
  rank_type: number;
  map_name: string;
  leetify_rating?: number | null;
};

export type PremierProfile = {
  ranks?: { premier?: number | null };
  recent_matches?: ProfileMatch[];
};
