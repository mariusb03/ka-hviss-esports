import type { ArchivedStatMatch as Game } from "./match-stat-history.ts";
import { members, won } from "./hub.ts";
import { players } from "./players.ts";
export function weekOf(instant: string) {
  const d = new Date(instant);
  if (!Number.isFinite(+d)) return "";
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
export function issue(games: Game[]) {
  const table = players
    .map((p) => {
      const lines = games.flatMap((g) => members(g).filter((x) => x.steam64_id === p.steamId));
      const ratings = lines.flatMap((x) => x.leetify_rating ?? []);
      return {
        ...p,
        n: lines.length,
        sample: ratings.length,
        impact: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : undefined,
        flashes: lines.reduce((a, r) => a + (r.flash_assist ?? 0), 0),
        kills: lines.reduce((a, r) => a + (r.total_kills ?? 0), 0),
        mvps: lines.reduce((a, r) => a + (r.mvps ?? 0), 0),
      };
    })
    .filter((p) => p.n);
  const scored = games.filter((g) => g.teamScore);
  return {
    table,
    wins: scored.filter(won).length,
    scored: scored.length,
    assists: table.reduce((a, p) => a + p.flashes, 0),
    squad: games.filter((g) => members(g).length === 5).length,
  };
}
