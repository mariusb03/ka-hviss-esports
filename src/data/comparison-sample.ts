import { form } from "./career.ts";
import { mean, row, performance } from "./hub.ts";
import type { ArchivedStatMatch as Game } from "./match-stat-history.ts";

export const metrics = [
  ["ADR", "dpr"],
  ["Kills", "total_kills"],
  ["Flash assists", "flash_assist"],
  ["MVPs", "mvps"],
  ["Trade kills", "trade_kills_succeed"],
] as const;

export function comparisonSample(
  games: Game[],
  id: string,
  partner: string,
  map: string,
  scope: string,
  limit: number,
  index: Parameters<typeof performance>[2],
) {
  const matches = games
    .filter((g) => {
      if (map && g.map !== map) return false;
      const self = row(g, id);
      if (!self) return false;
      const other = row(g, partner);
      if (scope === "without") return !other;
      if (scope === "together")
        return !!other && self.initial_team_number > 0 && self.initial_team_number === other.initial_team_number;
      return true;
    })
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
    .slice(0, limit);
  const { ratings, spread } = form(matches, id);
  const { records, ct, t } = performance(matches, id, index);
  const axis = metrics.map(([, key]) => {
    const values = records.flatMap(({ p }) => p[key] ?? []);
    return { value: mean(values), count: values.length };
  });
  const scores = ratings.map((r) => r.v);
  return {
    axis,
    ct,
    t,
    count: matches.length,
    rated: scores.length,
    spread,
    low: scores.length ? Math.min(...scores) : undefined,
    high: scores.length ? Math.max(...scores) : undefined,
  };
}

export function comparableAxes(pair: ReturnType<typeof comparisonSample>[]) {
  return metrics.flatMap(([label], i) => {
    const a = pair[0].axis[i],
      b = pair[1].axis[i];
    if (a.count < 3 || b.count < 3 || a.value == null || b.value == null) return [];
    const scale = Math.max(a.value, b.value);
    if (!scale) return [];
    return [{ label, values: [a.value / scale, b.value / scale] }];
  });
}
