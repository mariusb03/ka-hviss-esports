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

export type RatingPoint = {
  id: string;
  date: string;
  rating: number;
  outcome: string;
  mapName: string;
};

export type RatingPlayer = {
  name: string;
  steamId: string;
  currentRating: number | null;
  history: RatingPoint[];
};

export type RosterRating = RatingPlayer & {
  overview: { aim: number | null; utility: number | null; recentLeetify: number | null };
};
