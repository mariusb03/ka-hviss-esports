export type MapMatch = {
  map_name: string;
  data_source: string;
  finished_at: string;
  team_scores: { team_number: number; score: number }[];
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
    .filter((match) => match.data_source === "matchmaking")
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
    if (!player || !match.map_name || match.team_scores.length !== 2) continue;
    const own = match.team_scores.find((team) => team.team_number === player.initial_team_number);
    const other = match.team_scores.find((team) => team.team_number !== player.initial_team_number);
    if (!own || !other || !Number.isFinite(own.score) || !Number.isFinite(other.score)) continue;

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
    row.wins += Number(own.score > other.score);
    row.draws += Number(own.score === other.score);
    row.losses += Number(own.score < other.score);
    row.kills += player.total_kills;
    row.deaths += player.total_deaths;
    if (
      typeof player.total_damage === "number" &&
      Number.isFinite(player.total_damage) &&
      typeof player.rounds_count === "number" &&
      player.rounds_count > 0 &&
      Number.isFinite(player.rounds_count)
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
        kd: row.deaths > 0 ? row.kills / row.deaths : null,
        adr: row.rounds > 0 ? row.damage / row.rounds : null,
        leetify: row.rated > 0 ? row.rating / row.rated : null,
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
