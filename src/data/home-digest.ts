import type { ArchivedStatMatch } from "./match-stat-history.ts";
import { ids, row, won } from "./hub.ts";

export function personalDigest(matches: ArchivedStatMatch[], steamId: string) {
  const recent = matches.filter((g) => row(g, steamId)).slice(0, 5);
  const scored = recent.filter((g) => g.teamScore);
  const ratings = recent.flatMap((g) => row(g, steamId)?.leetify_rating ?? []);
  return {
    latest: recent[0],
    games: recent.length,
    wins: scored.filter(won).length,
    scored: scored.length,
    count: ratings.length,
    rating: ratings.length ? (100 * ratings.reduce((a, b) => a + b, 0)) / ratings.length : undefined,
  };
}

export function readMatchIds(matches: ArchivedStatMatch[]) {
  return ["", ...matches.flatMap(ids), ""].join("|");
}

export function unreadMatches(matches: ArchivedStatMatch[], seen: string, previous: string) {
  if (!seen) return previous ? matches.filter((g) => Date.parse(g.finishedAt) > Date.parse(previous)) : [];
  const known = new Set(seen.split("|"));
  return matches.filter((g) => !ids(g).some((id) => known.has(id)));
}

export function latestRecord(ratings: { g: ArchivedStatMatch; v: number }[], fresh: Set<string>) {
  // A new personal high may be followed by another match before Home is opened.
  let best = -Infinity;
  let record;
  for (const item of ratings.slice().reverse()) {
    if (item.v > best) {
      if (best !== -Infinity && fresh.has(item.g.id)) record = item;
      best = item.v;
    }
  }
  return record;
}
