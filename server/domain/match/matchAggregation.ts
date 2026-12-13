import type { PersonalForm } from "../rating/personalForm.ts";
import type { RatingChange } from "../rating/premierRating.ts";
import { matchGroupKey } from "./matchIdentity.ts";
import type { Match, PlayerHistory, PlayerStats } from "./matchTypes.ts";

export type PlayerResult = PlayerHistory & {
  form: ReadonlyMap<string, PersonalForm>;
  ratings: ReadonlyMap<string, RatingChange>;
};

function enrichMatch(match: Match, owner: PlayerResult): Match {
  return {
    ...match,
    stats: match.stats.map((stats) => {
      const ownRow = stats.steam64_id === owner.steamId;
      const rating = ownRow ? owner.ratings.get(match.id) : undefined;
      const form = ownRow ? owner.form.get(matchGroupKey(match)) : undefined;
      return {
        ...stats,
        cs_rating_before: rating?.before ?? null,
        cs_rating_after: rating?.after ?? null,
        cs_rating_change: rating?.change ?? null,
        form_delta: form?.delta ?? null,
        form_matches: form?.matches,
      };
    }),
  };
}

// Only mutate rows created by enrichMatch. The first copy owns all other fields.
function mergePlayerStats(existing: PlayerStats[], incoming: PlayerStats[]) {
  for (const stats of incoming) {
    const row = existing.find((player) => player.steam64_id === stats.steam64_id);
    if (!row) {
      existing.push(stats);
      continue;
    }
    if (row.cs_rating_after == null && stats.cs_rating_after != null) {
      row.cs_rating_before = stats.cs_rating_before;
      row.cs_rating_after = stats.cs_rating_after;
      row.cs_rating_change = stats.cs_rating_change;
    }
    if (row.form_delta == null && stats.form_delta != null) {
      row.form_delta = stats.form_delta;
      row.form_matches = stats.form_matches;
    }
  }
}

export function groupMatches(results: PlayerResult[], groupKey?: string) {
  const grouped = new Map<string, Match>();
  for (const result of results) {
    for (const match of result.matches) {
      const key = matchGroupKey(match);
      if (groupKey && key !== groupKey) continue;

      const enriched = enrichMatch(match, result);
      const existing = grouped.get(key);
      if (existing) mergePlayerStats(existing.stats, enriched.stats);
      else grouped.set(key, enriched);
    }
  }
  return grouped;
}
