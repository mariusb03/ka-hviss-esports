import type { ProfileMatch, PremierProfile } from "../../../shared/premier.ts";
import { finiteRatio } from "../../../shared/statistics.ts";
export type { ProfileMatch };
const PREMIER_RANK_TYPE = 11;
const RECENT_MATCHES = 5;
export type RatingChange = {
  before: number | null;
  after: number;
  change: number | null;
};

export function isPremierMatch(match: ProfileMatch) {
  return match.rank_type === PREMIER_RANK_TYPE && Number.isFinite(match.rank) && match.rank > 0;
}

export function buildRatingMap(matches: ProfileMatch[]) {
  const premier = chronologicalPremierMatches(matches).reverse();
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
  return historyFromSorted(chronologicalPremierMatches(matches));
}

export function chronologicalPremierMatches(matches: ProfileMatch[]) {
  const latestById = new Map<string, { match: ProfileMatch; time: number; index: number }>();
  for (const [index, match] of matches.entries()) {
    const time = Date.parse(match.finished_at);
    if (!isPremierMatch(match) || !Number.isFinite(time)) continue;
    const earlier = latestById.get(match.id);
    // Keep the latest valid copy. Equal timestamps keep the first provider record.
    if (!earlier || time > earlier.time) latestById.set(match.id, { match, time, index });
  }
  return [...latestById.values()].sort((a, b) => a.time - b.time || a.index - b.index).map(({ match }) => match);
}

function historyFromSorted(premier: ProfileMatch[]) {
  const history = premier.map((match) => ({
    id: match.id,
    date: match.finished_at,
    rating: match.rank,
    outcome: match.outcome,
    mapName: match.map_name,
  }));

  // Missing ratings still occupy a place in the five-match window.
  const recent = premier
    .slice(-RECENT_MATCHES)
    .reverse()
    .flatMap(({ leetify_rating: rating }) =>
      typeof rating === "number" && Number.isFinite(rating) ? [rating] : [],
    );
  const recentLeetify = finiteRatio(
    recent.reduce((sum, rating) => sum + rating, 0),
    recent.length,
  );
  return { history, recentLeetify };
}

// Comparison needs a baseline immediately before the five-game form window.
export function summarizePremierForm(profile: PremierProfile) {
  const rated = chronologicalPremierMatches(profile.recent_matches ?? []);
  const { history, recentLeetify } = historyFromSorted(rated);
  const baseline = rated[rated.length - RECENT_MATCHES - 1];
  const latest = rated[rated.length - 1];
  const recent = rated.slice(-RECENT_MATCHES).reverse();
  return {
    currentRating: profile.ranks?.premier ?? null,
    history,
    recent: recent.map((match, index) => {
      const previous = recent[index + 1] ?? baseline;
      return { ...match, change: previous ? match.rank - previous.rank : null };
    }),
    recentRating: recentLeetify,
    ratingChange: latest && baseline ? latest.rank - baseline.rank : null,
  };
}
