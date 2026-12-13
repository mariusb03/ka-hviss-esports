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
