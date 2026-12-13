import type { Match, PlayerHistory } from "./matchTypes.ts";

// Feed grouping and form have historically used the source ID without a mode prefix.
export function matchGroupKey(match: Match) {
  return match.data_source_match_id || match.id;
}

export function leaderboardKey(match: Match) {
  return match.data_source_match_id ? `${match.data_source}:${match.data_source_match_id}` : match.id;
}

export function findMatchGroup(histories: PlayerHistory[], matchId: string) {
  const requested = histories.flatMap((history) => history.matches).find((match) => match.id === matchId);
  if (!requested) return undefined;

  const key = matchGroupKey(requested);
  // Keep the complete history of each participant for personal form.
  return {
    key,
    histories: histories.filter(({ matches }) => matches.some((match) => matchGroupKey(match) === key)),
  };
}
