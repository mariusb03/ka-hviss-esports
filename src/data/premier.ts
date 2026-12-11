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

type RecentMatch = {
  id: string;
  finished_at: string;
  rank: number;
  rank_type: number;
  outcome: string;
  map_name: string;
  leetify_rating?: number | null;
};

export type PremierProfile = {
  ranks?: { premier?: number | null };
  recent_matches?: RecentMatch[];
};

export function summarizePremierForm(profile: PremierProfile) {
  const rated = (profile.recent_matches ?? []).filter(match => match.rank_type === 11 &&
    Number.isFinite(match.rank) && match.rank > 0 && Number.isFinite(Date.parse(match.finished_at)))
    .sort((a, b) => Date.parse(a.finished_at) - Date.parse(b.finished_at));
  const history: RatingPoint[] = rated.map(match => ({
    id: match.id, date: match.finished_at, rating: match.rank, outcome: match.outcome, mapName: match.map_name,
  }));
  const recent = rated.slice(-5).reverse();
  const values = recent.flatMap(({ leetify_rating: rating }) =>
    typeof rating === "number" && Number.isFinite(rating) ? [rating] : []);
  const baseline = rated.at(-6);
  const latest = rated.at(-1);
  return {
    currentRating: profile.ranks?.premier ?? null,
    history,
    recent: recent.map((match, index) => {
      const previous = recent[index + 1] ?? baseline;
      return { ...match, change: previous ? match.rank - previous.rank : null };
    }),
    recentRating: values.length ? values.reduce((sum, rating) => sum + rating, 0) / values.length : null,
    ratingChange: latest && baseline ? latest.rank - baseline.rank : null,
  };
}
