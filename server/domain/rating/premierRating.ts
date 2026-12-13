const PREMIER_RANK_TYPE = 11;
const RECENT_MATCHES = 5;

export type ProfileMatch = {
  id: string;
  finished_at: string;
  outcome: string;
  rank: number;
  rank_type: number;
  map_name: string;
  leetify_rating?: number | null;
};

export type RatingChange = {
  before: number | null;
  after: number;
  change: number | null;
};

export function isPremierMatch(match: ProfileMatch) {
  return match.rank_type === PREMIER_RANK_TYPE && match.rank > 0;
}

export function buildRatingMap(matches: ProfileMatch[]) {
  const premier = matches.filter(isPremierMatch).sort((a, b) =>
    new Date(b.finished_at).getTime() - new Date(a.finished_at).getTime());
  const ratings = new Map<string, RatingChange>();

  premier.forEach((match, index) => {
    const before = premier[index + 1]?.rank ?? null;
    ratings.set(match.id, {
      before,
      after: match.rank,
      change: before !== null ? match.rank - before : null,
    });
  });
  return ratings;
}

export function buildPremierHistory(matches: ProfileMatch[]) {
  const premier = matches.filter(isPremierMatch)
    .sort((a, b) => Date.parse(a.finished_at) - Date.parse(b.finished_at));
  const history = premier.map(match => ({
    id: match.id,
    date: match.finished_at,
    rating: match.rank,
    outcome: match.outcome,
    mapName: match.map_name,
  }));

  // Missing ratings still occupy a place in the five-match window.
  const recent = premier.slice(-RECENT_MATCHES).flatMap(({ leetify_rating: rating }) =>
    typeof rating === "number" && Number.isFinite(rating) ? [rating] : []);
  const recentLeetify = recent.length
    ? recent.reduce((sum, rating) => sum + rating, 0) / recent.length
    : null;
  return { history, recentLeetify };
}
