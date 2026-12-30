import { veto } from "../../data/career.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import { scoredTeam } from "../chemistry/index.ts";

export function strategy(games: Game[], team: string[], pool: string[], bans: string[]) {
  const cards = veto(games.filter(scoredTeam), team, pool);
  const remaining = pool.filter((m) => !bans.includes(m));
  const ranked = cards.filter((c) => remaining.includes(c.map) && c.n >= 3);
  const high = ranked[0],
    low = ranked.at(-1);
  const distinct = team.length === 5 && high && low && Math.round(high.score * 100) > Math.round(low.score * 100);
  return {
    cards,
    remaining,
    protect: distinct ? high : undefined,
    avoid: distinct ? low : undefined,
    decider: remaining.length === 1 && pool.length >= 2 ? remaining[0] : undefined,
  };
}
export type SideRecord = { side: "T" | "CT"; wins: number; rounds: number };
export function briefing(sides: SideRecord[]) {
  const [a, b] = sides;
  if (!a || !b || Math.min(a.rounds, b.rounds) < 10)
    return "Limited side history. Agree on a pistol buy and a fallback call before loading in.";
  const gap = a.wins / a.rounds - b.wins / b.rounds;
  if (Math.abs(gap) < 0.05)
    return "Close side records. Prepare both pistol rounds and agree on a second-round buy.";
  return (gap < 0 ? a : b).side === "CT"
    ? "Rehearse CT retakes. Pair the first contact with a trade and save a flash for the retake."
    : "Rehearse T entries. Assign the first flash and name the player trading the entry.";
}
