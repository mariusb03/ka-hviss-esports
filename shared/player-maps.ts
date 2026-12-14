import { scoreForTeam, type TeamScore } from "./match-scores.ts";
import { finiteRatio, isNonnegativeFinite } from "./statistics.ts";

export type MapMatch = {
  map_name: string;
  data_source: string;
  finished_at: string;
  team_scores?: TeamScore[];
  stats: {
    steam64_id: string;
    initial_team_number: number;
    total_kills: number;
    total_deaths: number;
    total_damage?: number | null;
    rounds_count?: number | null;
    leetify_rating: number | null;
  }[];
};

export const mapSampleLimit = 30;

export function summarizePlayerMaps(matches: MapMatch[], steamId: string) {
  const recent = matches
    .filter((match) => match.data_source === "matchmaking" && Number.isFinite(Date.parse(match.finished_at)))
    .sort((a, b) => Date.parse(b.finished_at) - Date.parse(a.finished_at));
  const maps = new Map<
    string,
    {
      games: number;
      wins: number;
      draws: number;
      losses: number;
      kills: number;
      deaths: number;
      damage: number;
      rounds: number;
      rating: number;
      rated: number;
    }
  >();
  let size = 0;
  for (const match of recent) {
    if (size === mapSampleLimit) break;
    const player = match.stats.find((stats) => stats.steam64_id === steamId);
    if (!player || !match.map_name) continue;
    const score = scoreForTeam(match.team_scores, player.initial_team_number);
    if (!score) continue;

    const row = maps.get(match.map_name) ?? {
      games: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      kills: 0,
      deaths: 0,
      damage: 0,
      rounds: 0,
      rating: 0,
      rated: 0,
    };
    row.games++;
    row.wins += Number(score.own > score.opponent);
    row.draws += Number(score.own === score.opponent);
    row.losses += Number(score.own < score.opponent);
    if (isNonnegativeFinite(player.total_kills) && isNonnegativeFinite(player.total_deaths)) {
      row.kills += player.total_kills;
      row.deaths += player.total_deaths;
    }
    if (
      isNonnegativeFinite(player.total_damage) &&
      isNonnegativeFinite(player.rounds_count) &&
      player.rounds_count > 0
    ) {
      row.damage += player.total_damage;
      row.rounds += player.rounds_count;
    }
    if (typeof player.leetify_rating === "number" && Number.isFinite(player.leetify_rating)) {
      row.rating += player.leetify_rating;
      row.rated++;
    }
    maps.set(match.map_name, row);
    size++;
  }

  return {
    size,
    rows: [...maps]
      .map(([name, row]) => ({
        name,
        games: row.games,
        wins: row.wins,
        draws: row.draws,
        losses: row.losses,
        kd: finiteRatio(row.kills, row.deaths),
        adr: finiteRatio(row.damage, row.rounds),
        leetify: finiteRatio(row.rating, row.rated),
      }))
      .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name)),
  };
}

export type PlayerMapRow = ReturnType<typeof summarizePlayerMaps>["rows"][number];

export function pairPlayerMaps(left: PlayerMapRow[], right: PlayerMapRow[]) {
  const first = new Map(left.map((map) => [map.name, map]));
  const second = new Map(right.map((map) => [map.name, map]));
  return [...new Set([...first.keys(), ...second.keys()])]
    .map((name) => ({ name, left: first.get(name), right: second.get(name) }))
    .sort(
      (a, b) =>
        (b.left?.games ?? 0) + (b.right?.games ?? 0) - (a.left?.games ?? 0) - (a.right?.games ?? 0) ||
        a.name.localeCompare(b.name),
    );
}
