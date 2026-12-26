import type { ArchivedStatMatch as Game } from "./match-stat-history.ts";
import { members, won } from "./hub.ts";
export const questions = ["Win", "Most kills", "Highest ADR", "Rounds", "First Nupix kill", "Team kill"];
export function settle(g: Game, picks: string[], first?: string, tk?: boolean) {
  const rows = members(g);
  function best(k: "total_kills" | "dpr", pick: string) {
    if (!rows.length || rows.some((r) => r[k] == null)) return undefined;
    return rows.some((r) => r.steam64_id === pick && r[k] === Math.max(...rows.map((r) => r[k]!)));
  }
  return [
    g.teamScore ? String(won(g)) === picks[0] : undefined,
    best("total_kills", picks[1]),
    best("dpr", picks[2]),
    g.teamScore ? String(g.teamScore[0] + g.teamScore[1]) === picks[3] : undefined,
    first ? first === picks[4] : undefined,
    tk == null ? undefined : String(tk) === picks[5],
  ];
}
export function target(games: Game[], created: string, missingMonths: readonly string[] = []) {
  const after = Date.parse(created) + 3600000;
  const game = games
    .filter((g) => Date.parse(g.finishedAt) >= after)
    .sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt))[0];
  if (!game) return undefined;
  // Archive partitions are UTC months. A gap before the candidate could hide an earlier game.
  const start = new Date(after).toISOString().slice(0, 7);
  const end = new Date(game.finishedAt).toISOString().slice(0, 7);
  return missingMonths.some((month) => month >= start && month <= end) ? undefined : game;
}
