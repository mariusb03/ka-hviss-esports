import { groups, mean, members, performance, row, won } from "../../data/hub.ts";
import { players } from "../../data/players.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import type { CompetitionPlayer } from "../../replay/competition.ts";
import { scoredTeam } from "../chemistry/index.ts";

export function rosterIds(value: string) {
  return [...new Set(value.split(",").filter((id) => players.some((p) => p.steamId === id)))].slice(0, 5);
}
export function record(games: Game[]) {
  const wins = games.filter(won).length,
    draws = games.filter((g) => g.teamScore![0] === g.teamScore![1]).length;
  return games.length ? `${wins}W · ${draws}D · ${games.length - wins - draws}L` : "No games";
}
export function scout(history: Game[], index: Readonly<Record<string, readonly CompetitionPlayer[] | undefined>>) {
  const games = history.filter(scoredTeam);
  const stacks = groups(games, 5).sort((a, b) => b.list.length - a.list.length);
  const last = games.find((g) => members(g).length === 5);
  const pool = players.map((player) => {
    const id = player.steamId;
    const s = performance(games.filter((g) => row(g, id)).slice(0, 20), id, index);
    const flashes = s.records.flatMap((r) => r.p.flash_assist ?? []);
    return {
      player,
      id,
      base: mean(s.records.flatMap((r) => r.p.leetify_rating ?? [])),
      entry: s.demos.length >= 3 ? (s.opening + s.losses) / s.demos.length : 0,
      flash: flashes.length >= 3 ? mean(flashes)! : 0,
    };
  });
  return {
    games,
    pool,
    pairs: groups(games, 2),
    recent: last ? members(last).map((p) => p.steam64_id) : [],
    regular: stacks[0]?.key.split("/") ?? [],
  };
}
export function lineup(data: ReturnType<typeof scout>, ids: string[]) {
  const shared = ids.length < 2 ? [] : data.games.filter((g) => ids.every((id) => row(g, id)));
  const pairs = data.pairs.filter((p) => p.list.length >= 5 && p.key.split("/").every((id) => ids.includes(id)));
  const maps = [...new Set(shared.flatMap((g) => (g.map ? [g.map] : [])))]
    .map((map) => {
      const list = shared.filter((g) => g.map === map);
      return { map, list, score: (list.filter(won).length + 1) / (list.length + 2) };
    })
    .sort((a, b) => b.score - a.score || b.list.length - a.list.length);
  const team = ids.map((id) => data.pool.find((p) => p.id === id)!);
  const entry = team.filter((p) => p.entry > 0).sort((a, b) => b.entry - a.entry)[0];
  const support = team.filter((p) => p !== entry && p.flash > 0).sort((a, b) => b.flash - a.flash)[0];
  const slots = team.map((p) => {
    const ratings = shared.flatMap((g) => row(g, p.id)?.leetify_rating ?? []);
    return {
      ...p,
      role: p === entry ? "Entry" : p === support ? "Support" : "Flex",
      delta: p.base != null && ratings.length >= 3 ? 100 * (mean(ratings)! - p.base) : undefined,
    };
  });
  return { shared, pairs, maps, slots, entry, support };
}
