import type { ArchivedStatMatch as Game } from "../../../data/match-stat-history.ts";
import { players } from "../../../data/players.ts";
import { row } from "../../../data/hub.ts";

export const events = {
  leetify_rating: "Leetify",
  total_kills: "Kills",
  dpr: "ADR",
  flash_assist: "Flash assists",
  trade_kills_succeed: "Trades",
  mvps: "MVPs",
};
export type EventStat = keyof typeof events;
export function careerGames(games: Game[], id: string) {
  return games
    .filter((g) => row(g, id) && Number.isFinite(Date.parse(g.finishedAt)))
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
}

export function personalBest(games: Game[], id: string, key: EventStat) {
  let best: { value: number; game: Game } | undefined;
  for (const game of games) {
    const value = row(game, id)?.[key];
    if (value != null && Number.isFinite(value) && (!best || value > best.value)) best = { value, game };
  }
  return best;
}

export function race(newestFirst: readonly { lead: number }[]) {
  let left = 0,
    right = 0,
    leftSets = 0,
    rightSets = 0;
  for (const { lead } of [...newestFirst].reverse()) {
    if (lead > 0) left++;
    if (lead < 0) right++;
    if (left === 5 || right === 5) {
      if (left === 5) leftSets++;
      else rightSets++;
      left = right = 0;
    }
  }
  const leader = newestFirst[0]?.lead ?? 0;
  let streak = 0;
  if (leader)
    for (const r of newestFirst) {
      if (r.lead !== leader) break;
      streak++;
    }
  return { left, right, leftSets, rightSets, leader, streak };
}
// Only compare games where both players were on the same side and both have the selected stat.
export function rivalries(games: Game[], id: string, key: EventStat) {
  return players
    .filter((p) => p.steamId !== id)
    .map((rival) => {
      const shared = games.flatMap((game) => {
        const left = row(game, id),
          right = row(game, rival.steamId);
        if (
          !left ||
          !right ||
          !Number.isInteger(left.initial_team_number) ||
          ![2, 3].includes(left.initial_team_number) ||
          game.stats.filter((p) => p.steam64_id === id || p.steam64_id === rival.steamId).length !== 2 ||
          left.initial_team_number !== right.initial_team_number
        )
          return [];
        const a = left[key],
          b = right[key];
        if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) return [];
        return [{ game, a, b, lead: Math.sign(a - b) }];
      });
      const rounds = shared.slice(0, 10);
      const ahead = rounds.filter((g) => g.lead > 0).length;
      const behind = rounds.filter((g) => g.lead < 0).length;
      return {
        rival,
        rounds,
        ahead,
        behind,
        race: race(shared),
        shared: shared.length,
        ties: rounds.length - ahead - behind,
      };
    })
    .sort(
      (a, b) => b.rounds.length - a.rounds.length || Math.abs(a.ahead - a.behind) - Math.abs(b.ahead - b.behind),
    );
}

// Rows are newest first. A name may represent multiple opponents in one replay.
export function meetingsForName(rows: readonly { key: string; wins: number; losses: number }[]) {
  const margins = new Map<string, number>();
  for (const r of rows) margins.set(r.key, (margins.get(r.key) ?? 0) + r.wins - r.losses);
  const [last, ...past] = margins.values();
  return { meetings: margins.size, revenge: last > 0 && past.some((n) => n < 0) };
}
