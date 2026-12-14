import type { ExtraStatLine, ExtraStatMatch } from "./extra-match-stats.ts";

export type ArchivedStatMatch = ExtraStatMatch & {
  key: string;
  finishedAt: string;
  mode?: string;
  previousIds?: string[];
  map?: string;
  teamScore?: [number, number];
};

const numericFields = [
  "total_kills",
  "leetify_rating",
  "total_hs_kills",
  "flashbang_hit_friend",
  "flashbang_hit_foe",
  "flash_assist",
  "trade_kills_succeed",
  "traded_deaths_succeed",
  "he_thrown",
  "smoke_thrown",
  "molotov_thrown",
  "flashbang_thrown",
  "utility_on_death_avg",
  "spray_accuracy",
  "reaction_time",
  "mvps",
  "dpr",
  "rounds_survived_percentage",
  "multi3k",
  "multi4k",
  "multi5k",
] as const satisfies readonly (keyof ExtraStatLine)[];

export function compactExtraStats(
  player: Pick<ExtraStatLine, "steam64_id" | "name" | "initial_team_number"> &
    Partial<Record<(typeof numericFields)[number], number | null>>,
): ExtraStatLine {
  const row: ExtraStatLine = {
    steam64_id: player.steam64_id,
    name: player.name,
    initial_team_number: player.initial_team_number,
  };
  for (const field of numericFields) {
    const value = player[field];
    if (typeof value === "number" && Number.isFinite(value)) row[field] = value;
  }
  return row;
}

export function mergeStatHistory(archive: ArchivedStatMatch[], current: ArchivedStatMatch[]) {
  const matches = new Map<string, ArchivedStatMatch>();
  const byId = new Map<string, string>();
  for (const match of [...archive, ...current]) {
    if (!match.id || !match.key || !Number.isFinite(Date.parse(match.finishedAt)) || !Array.isArray(match.stats))
      continue;
    const oldKey = byId.get(match.id) ?? match.key;
    const previous = matches.get(match.key) ?? matches.get(oldKey);
    const stats = new Map(previous?.stats.map((player) => [player.steam64_id, player]));
    for (const row of match.stats) {
      if (!/^\d{17}$/.test(row.steam64_id)) continue;
      const player = compactExtraStats(row);
      const old = stats.get(row.steam64_id);
      stats.set(row.steam64_id, {
        ...old,
        ...player,
        name: player.name || old?.name || "",
        initial_team_number: player.initial_team_number || old?.initial_team_number || 0,
      });
    }
    if (!stats.size) continue;
    const ids = [
      ...new Set([
        match.id,
        ...(match.previousIds ?? []),
        ...(previous ? [previous.id, ...(previous.previousIds ?? [])] : []),
      ]),
    ];
    matches.delete(oldKey);
    matches.set(match.key, {
      id: match.id,
      key: match.key,
      finishedAt: new Date(match.finishedAt).toISOString(),
      mode: match.mode || previous?.mode,
      map: match.map || previous?.map,
      teamScore:
        Array.isArray(match.teamScore) &&
        match.teamScore.length === 2 &&
        match.teamScore.every((value) => Number.isInteger(value) && value >= 0)
          ? match.teamScore
          : previous?.teamScore,
      stats: [...stats.values()].sort((a, b) => a.steam64_id.localeCompare(b.steam64_id)),
      previousIds: ids.length > 1 ? ids.slice(1).sort() : undefined,
    });
    for (const id of ids) byId.set(id, match.key);
  }
  return [...matches.values()].sort(
    (a, b) => b.finishedAt.localeCompare(a.finishedAt) || a.key.localeCompare(b.key),
  );
}
