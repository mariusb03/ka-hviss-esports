import type { RosterRating } from "../data/premier";
import { players } from "../data/players";

export const orders = {
  number: "Squad #",
  premier: "Premier",
  recentLeetify: "Leetify",
  aim: "Aim",
  utility: "Utility",
} as const;
export type Order = keyof typeof orders;

export function orderRoster(stats: RosterRating[], order: Order) {
  const byId = new Map(stats.map((s) => [s.steamId, s]));
  const rows = players.map((player) => {
    const data = byId.get(player.steamId);
    const raw = order === "number" ? null : order === "premier" ? data?.currentRating : data?.overview?.[order];
    const value = typeof raw === "number" && Number.isFinite(raw) && (order !== "premier" || raw > 0) ? raw : null;
    return { player, data, value };
  });
  if (order !== "number") rows.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
  return rows.map((row) => ({
    ...row,
    rank: row.value === null ? null : rows.findIndex((r) => r.value === row.value) + 1,
  }));
}
