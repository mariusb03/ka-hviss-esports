import type { MapMatch } from "../../shared/player-maps.ts";
import type { RatingPoint } from "./premier.ts";

export type MatchPlayerStats = MapMatch["stats"][number] & {
  total_assists?: number | null;
  kd_ratio?: number | null;
  dpr?: number | null;
};

export type PlayerMatch = Omit<MapMatch, "stats"> & { id: string; stats: MatchPlayerStats[] };

type SharedMatch = {
  id: string;
  map: string;
  date: string;
  mode: string;
  score: { own: number; opponent: number } | null;
  left: MatchPlayerStats;
  right: MatchPlayerStats;
};

function scoreForTeam(scores: PlayerMatch["team_scores"], team: number) {
  if (scores.length !== 2) return null;
  const own = scores.find((item) => item.team_number === team)?.score;
  const opponent = scores.find((item) => item.team_number !== team)?.score;
  return typeof own === "number" &&
    Number.isFinite(own) &&
    typeof opponent === "number" &&
    Number.isFinite(opponent)
    ? { own, opponent }
    : null;
}

export function matchesAsTeammates(left: PlayerMatch[], right: PlayerMatch[], leftId: string, rightId: string) {
  if (leftId === rightId) return [];
  const rightById = new Map(right.map((match) => [match.id, match]));
  const shared = new Map<string, SharedMatch>();
  for (const match of left) {
    if (!match.id || shared.has(match.id) || !Number.isFinite(Date.parse(match.finished_at))) continue;
    const other = rightById.get(match.id);
    if (!other) continue;
    const first = match.stats.find((player) => player.steam64_id === leftId);
    const second = other.stats.find((player) => player.steam64_id === rightId);
    if (
      !first ||
      !second ||
      !Number.isInteger(first.initial_team_number) ||
      first.initial_team_number <= 0 ||
      first.initial_team_number !== second.initial_team_number
    )
      continue;

    shared.set(match.id, {
      id: match.id,
      map: match.map_name,
      date: match.finished_at,
      mode: match.data_source,
      score:
        scoreForTeam(match.team_scores, first.initial_team_number) ??
        scoreForTeam(other.team_scores, first.initial_team_number),
      left: first,
      right: second,
    });
  }
  return [...shared.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

export function premierChanges(history: RatingPoint[]) {
  return new Map(
    history.map((point, index) => [point.id, index ? point.rating - history[index - 1].rating : null]),
  );
}
