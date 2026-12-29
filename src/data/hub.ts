import { uniquePlayerRows } from "../../shared/players.ts";
import type { ArchivedStatMatch as Game } from "./match-stat-history.ts";
import { players, playerIds } from "./players.ts";
import { lookupReplayRow } from "./extra-match-stats.ts";
import type { CompetitionPlayer } from "../replay/competition.ts";

export const ids = (g: Game) => [g.id, ...(g.previousIds ?? [])];
export const members = (g: Game) => g.stats.filter((p) => playerIds.has(p.steam64_id));
export const row = (g: Game, id: string) => members(g).find((p) => p.steam64_id === id);
export const won = (g: Game) => !!g.teamScore && g.teamScore[0] > g.teamScore[1];
export const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : undefined;
export const pct = (n: number, d: number) => (d ? Math.round((n * 100) / d) + "%" : "—");
export const rate = (games: Game[]) => {
  const scored = games.filter((g) => g.teamScore);
  return pct(scored.filter(won).length, scored.length) + " · " + scored.length;
};
export function coverage(
  g: Game,
  ready: (id: string) => boolean,
  clips: (id: string) => number,
  scan: (id: string) => boolean,
) {
  const keys = ids(g),
    replay = keys.find(ready),
    video = keys.find((k) => clips(k) > 0);
  return { g, replay, video, count: video ? clips(video) : 0, scanned: keys.some(scan) };
}
export function groups(games: Game[], size: 2 | 5) {
  const sets = new Map<string, Game[]>();
  for (const game of games) {
    if (!game.teamScore) continue;
    const team = members(game).sort((a, b) => a.steam64_id.localeCompare(b.steam64_id));
    const combos =
      size === 5
        ? team.length === 5
          ? [team]
          : []
        : team.flatMap((a, i) => team.slice(i + 1).map((b) => [a, b]));
    for (const combo of combos) {
      if (combo.some((p) => !p.initial_team_number || p.initial_team_number !== combo[0].initial_team_number))
        continue;
      const key = combo.map((p) => p.steam64_id).join("/");
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key)!.push(game);
    }
  }
  return [...sets]
    .map(([key, list]) => ({
      key,
      list,
      score: (list.filter(won).length + 2) / (list.length + 4),
      names: key
        .split("/")
        .map((id) => players.find((p) => p.steamId === id)?.name)
        .join(" + "),
    }))
    .sort((a, b) => b.score - a.score || b.list.length - a.list.length);
}
export function performance(
  games: Game[],
  id: string,
  index: Readonly<Record<string, readonly CompetitionPlayer[] | undefined>>,
) {
  const records = games.flatMap((g) => {
    const p = row(g, id);
    if (!p) return [];
    const key = ids(g).find((k) => index[k]);
    const demo = key ? lookupReplayRow(p, index[key]) : undefined;
    return [{ g, p, key, demo }];
  });
  const demos = records.flatMap((r) => (r.demo ? [r.demo] : []));
  const sum = (fn: (d: CompetitionPlayer) => number) => demos.reduce((n, d) => n + fn(d), 0);
  const adr = records.flatMap(({ p }) => (p.dpr == null ? [] : [p.dpr]));
  const avg = mean(adr);
  const trades = demos.flatMap((d) => d.exchanges ?? []);
  const sides = (side: "CT" | "T") =>
    [sum((d) => d.sides?.[side][0] ?? 0), sum((d) => d.sides?.[side][1] ?? 0)] as const;
  return {
    records,
    demos,
    adr,
    avg,
    sd: adr.length > 1 ? Math.sqrt(mean(adr.map((v) => (v - avg!) ** 2))!) : undefined,
    trades,
    ct: sides("CT"),
    t: sides("T"),
    opening: sum((d) => d.openingWins),
    losses: sum((d) => d.openingLosses),
    clutches: sum((d) => d.clutchWins),
    attempts: sum((d) => d.attempts ?? 0),
    spent: sum((d) => d.spent ?? 0),
    kills: sum((d) => d.spendKills ?? 0),
    close: records.map((r) => r.g).filter((g) => g.teamScore && Math.abs(g.teamScore[0] - g.teamScore[1]) <= 2),
    swings: records.flatMap((r) => r.demo?.swings?.map((round) => ({ round, id: r.key!, map: r.g.map })) ?? []),
  };
}
export const ranks = [
  [1, "Rookie"],
  [2, "Regular"],
  [5, "Playmaker"],
  [10, "Veteran"],
  [12, "Anchor"],
  [15, "Tactician"],
  [18, "Closer"],
  [21, "Vanguard"],
  [25, "Captain"],
  [30, "Mastermind"],
  [35, "All-Star"],
  [40, "Legend"],
  [50, "Icon"],
  [60, "Hall of Fame"],
  [75, "Immortal"],
  [100, "Centurion"],
] as const;
// Archived scores put the roster majority first. Reverse that perspective for a minority player.
function wonByPlayer(game: Game, id: string) {
  if (!game.teamScore) return false;
  const roster = uniquePlayerRows(members(game));
  const sides = new Set(roster.map((p) => p.initial_team_number).filter((n) => n > 0));
  // Legacy summaries without any side fields store only the team result.
  if (roster.every((p) => p.initial_team_number == null)) return won(game);
  const side = row(game, id)?.initial_team_number;
  if (!side || side <= 0 || !Number.isInteger(side)) return false;
  if (sides.size === 1) return won(game);
  if (sides.size !== 2 || roster.some((p) => !(p.initial_team_number > 0))) return false;
  const own = roster.filter((p) => p.initial_team_number === side).length;
  const other = roster.length - own;
  if (own === other) return false;
  return own > other ? won(game) : game.teamScore[1] > game.teamScore[0];
}

export function progress(games: Game[], id: string) {
  const played = games.filter((g) => row(g, id)),
    wins = played.filter((game) => wonByPlayer(game, id)).length;
  const stars = played.reduce((n, g) => n + (row(g, id)?.mvps ?? 0), 0);
  const xp = played.length * 10 + wins * 10 + stars * 2,
    level = 1 + Math.floor(xp / 100);
  return {
    xp,
    level,
    wins,
    stars,
    title: ranks.filter(([n]) => level >= n).at(-1)![1],
    nextRank: ranks.find(([n]) => level < n),
  };
}
export function weekStart(now: Date) {
  const date = new Date(now);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString();
}

export function archiveLink(game: Game, ready: (id: string) => unknown) {
  const local = ids(game).find(ready);
  return local
    ? { href: "#review-" + local, label: "Review match" }
    : {
        href: "https://leetify.com/app/match-details/" + encodeURIComponent(game.id) + "/overview",
        label: "Leetify",
      };
}
