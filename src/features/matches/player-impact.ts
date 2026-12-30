import { players, type Player } from "../../data/players.ts";
import { isEnemyDuel, type RoundEvidence } from "../../replay/round-insights.ts";
import { normalizeDemoName as clean, type Round } from "../../replay/review.ts";
import type { ReviewRound } from "../../data/match-review.ts";

export const categories = ["Opening", "Trade", "Multikill", "Clutch"] as const;
export type ImpactEvent = {
  round: number;
  ms: number;
  kind: (typeof categories)[number];
  title: string;
  detail: string;
};
export type Impact = { player: Player; events: ImpactEvent[] };
export function playerImpact(
  replay: Round[],
  results: ReviewRound[],
  evidence: readonly RoundEvidence[],
  lineup: readonly { name: string; steam64_id: string }[],
) {
  const tracks: Impact[] = [];
  for (const player of players) {
    const row = lineup.find((p) => p.steam64_id === player.steamId);
    if (!row) continue;
    const names = new Set([clean(row.name), clean(player.name)]);
    const events: ImpactEvent[] = [];
    let seen = false;
    for (const r of replay) {
      const result = results.find((q) => q.number === r.number);
      if (!result?.side) continue;
      const roster = r.economy?.players.filter((m) => names.has(clean(m.name))) ?? [];
      // Published demos use short slot IDs. Never let a name override a known account.
      const conflict = r.duels.some(({ attacker, victim }) =>
        [attacker, victim].some(
          (c) => names.has(clean(c.name)) && /^\d{17}$/.test(c.id) && c.id !== player.steamId,
        ),
      );
      const unique =
        !conflict &&
        roster.length === 1 &&
        roster[0].side === result.side &&
        !lineup.some((p) => p.steam64_id !== player.steamId && clean(p.name) === clean(roster[0].name));
      const duels = r.duels.filter(isEnemyDuel);
      const mine = duels.filter(
        ({ attacker: a }) =>
          a.side === result.side &&
          (a.id === player.steamId ||
            (/^\d{1,3}$/.test(a.id) && unique && clean(a.name) === clean(roster[0].name))),
      );
      if (!unique && !mine.length) continue;
      seen = true;

      const round = r.number;
      for (const d of mine) {
        const ms = Math.ceil(d.seconds * 1000);
        const detail = d.victim.name + " · " + d.weapon.replaceAll("_", " ");
        if (d === duels[0]) events.push({ round, ms, kind: "Opening", title: "Opening kill", detail });
        if (d.delay != null)
          events.push({ round, ms, kind: "Trade", title: "Trade · " + d.delay.toFixed(1) + "s", detail });
      }
      if (mine.length >= 2)
        events.push({
          round,
          ms: Math.ceil(mine[mine.length - 1].seconds * 1000),
          kind: "Multikill",
          title: mine.length + " kills",
          detail: "Last kill · " + mine[mine.length - 1].victim.name,
        });
      const clutch = evidence.find((e) => e.number === round)?.clutch;
      if (unique && result.winner === "main" && clutch && clean(clutch.name) === clean(roster[0].name)) {
        events.push({
          round,
          ms: clutch.ms,
          kind: "Clutch",
          title: "1v" + clutch.opponents + " clutch",
          detail: "Last alive · round won",
        });
      }
    }
    if (seen) tracks.push({ player, events: events.sort((a, b) => a.round - b.round || a.ms - b.ms) });
  }
  return tracks;
}
