import { players } from "../../../data/players.ts";
import { row, members, won } from "../../../data/hub.ts";
import type { ArchivedStatMatch as Game } from "../../../data/match-stat-history.ts";
import { careerGames } from "./rivalry.ts";

export const traits = [
  ["Damage", "Enforcer", "Damage per round", "Press for early damage, then let a teammate take the next peek."],
  [
    "Headshots",
    "Sharpshooter",
    "Headshot kills per 20 rounds",
    "Take the first clean angle. Call for a flash before the swing.",
  ],
  ["Trades", "Wingman", "Trade kills per 20 rounds", "Shadow the entry and punish the return peek."],
  [
    "Flashes",
    "Playmaker",
    "Flash assists per 20 rounds",
    "Call the pop flash and let the entry swing on your timing.",
  ],
  ["Survival", "Survivor", "Rounds survived (%)", "Preserve utility for the late round and play the clock."],
  ["MVPs", "Finisher", "MVPs per 20 rounds", "Take responsibility for the final call when the round slows down."],
] as const;

function eligible(g: Game) {
  const team = members(g),
    side = team[0]?.initial_team_number;
  return (
    g.mode !== "matchmaking_wingman" &&
    g.teamScore?.every((n) => Number.isInteger(n) && n >= 0) &&
    g.teamScore[0] + g.teamScore[1] > 0 &&
    (side === 2 || side === 3) &&
    team.every((p) => p.initial_team_number === side) &&
    new Set(team.map((p) => p.steam64_id)).size === team.length
  );
}
function windowStats(games: Game[], id: string) {
  const sums = traits.map(() => ({ sum: 0, rounds: 0, n: 0 }));
  for (const g of games) {
    const p = row(g, id)!;
    const n = g.teamScore![0] + g.teamScore![1];
    const survival = p.rounds_survived_percentage;
    const values = [
      p.dpr == null ? null : p.dpr * n,
      p.total_hs_kills,
      p.trade_kills_succeed,
      p.flash_assist,
      survival == null || survival > 100 ? null : (survival <= 1 ? 100 * survival : survival) * n,
      p.mvps,
    ];
    values.forEach((v, i) => {
      if (v == null || !Number.isFinite(v) || v < 0) return;
      sums[i].sum += v;
      sums[i].rounds += n;
      sums[i].n++;
    });
  }
  return sums.map((s, i) => ({
    n: s.n,
    value: s.n >= 5 ? (s.sum / s.rounds) * (i === 0 || i === 4 ? 1 : 20) : undefined,
  }));
}
export function dna(history: Game[], id: string) {
  const games = history.filter(eligible);
  const pool = players.map((p) => {
    const played = careerGames(games, p.steamId);
    return {
      id: p.steamId,
      played,
      current: windowStats(played.slice(0, 20), p.steamId),
      prior: windowStats(played.slice(20, 40), p.steamId),
    };
  });
  const me = pool.find((p) => p.id === id)!;
  const axes = traits.map(([label, role, unit, tip], i) => {
    const readings = pool.flatMap((p) => p.current[i].value ?? []);
    const value = me.current[i].value;
    const peak = Math.max(...readings, 0);
    const mean = readings.reduce((a, b) => a + b, 0) / readings.length;
    return {
      label,
      role,
      unit,
      tip,
      peak,
      value,
      n: me.current[i].n,
      prior: me.prior[i].value,
      rank: value == null ? undefined : 1 + readings.filter((n) => n > value).length,
      total: readings.length,
      strength: readings.length >= 3 && mean > 0 && value != null ? value / mean : undefined,
    };
  });
  const best = axes
    .filter((a) => a.strength != null && a.strength > 0)
    .sort((a, b) => b.strength! - a.strength!)[0];
  const duos = players
    .filter((p) => p.steamId !== id)
    .flatMap((p) => {
      const games = me.played.filter((g) => row(g, p.steamId)).slice(0, 20);
      if (games.length < 5) return [];
      const wins = games.filter(won).length;
      return [{ player: p, n: games.length, wins, score: (wins + 2) / (games.length + 4) }];
    })
    .sort((a, b) => b.score - a.score || b.n - a.n);
  return { pool, me, axes, best, duos };
}
