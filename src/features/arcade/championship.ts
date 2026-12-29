import { uniquePlayerRows } from "../../../shared/players.ts";
import { members, won } from "../../data/hub.ts";
import { weekOf } from "../../data/edition.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import { players } from "../../data/players.ts";
import { week } from "./results.ts";

const challenges = [
  ["total_hs_kills", 10, "headshot kills", "Sharpshooter"],
  ["flash_assist", 2, "flash assists", "Flash support"],
  ["trade_kills_succeed", 3, "trade kills", "Cover fire"],
  ["dpr", 90, "ADR", "Heavy damage"],
] as const;

type Score = { playerId: string; game: Game; kills: number; win: boolean; bonus: boolean; measured?: number };
export const points = (score: Score) => score.kills + (score.win ? 5 : 0) + (score.bonus ? 5 : 0);

function standings(scores: Score[]) {
  const ranked = players
    .flatMap((player) => {
      const entries = scores
        .filter((s) => s.playerId === player.steamId)
        .sort((a, b) => points(b) - points(a) || Date.parse(b.game.finishedAt) - Date.parse(a.game.finishedAt));
      if (!entries.length) return [];
      const total = entries.slice(0, 3).reduce((sum, item) => sum + points(item), 0);
      return [{ player, entries, total }];
    })
    .sort((a, b) => b.total - a.total);
  return ranked.map((item) => ({ ...item, rank: ranked.findIndex((r) => r.total === item.total) + 1 }));
}

export function cupWeek(games: Game[], start: string) {
  const index = Math.floor(Date.parse(start) / week);
  const [field, target, unit, name] =
    challenges[((index % challenges.length) + challenges.length) % challenges.length];
  const scores: Score[] = [];
  let latest = -Infinity;
  let matches = 0;
  for (const game of games) {
    const roster = uniquePlayerRows(members(game));
    const side = roster[0]?.initial_team_number;
    if (
      !game.teamScore ||
      roster.length < 2 ||
      !Number.isInteger(side) ||
      side <= 0 ||
      roster.some(
        (r) =>
          r.initial_team_number !== side ||
          r.total_kills == null ||
          !Number.isInteger(r.total_kills) ||
          r.total_kills < 0,
      )
    )
      continue;
    matches++;
    latest = Math.max(latest, Date.parse(game.finishedAt));
    for (const line of roster) {
      const stat = line[field];
      const measured = stat != null && Number.isFinite(stat) && stat >= 0 ? stat : undefined;
      scores.push({
        playerId: line.steam64_id,
        game,
        kills: line.total_kills!,
        win: won(game),
        bonus: measured != null && measured >= target,
        measured,
      });
    }
  }
  const before = standings(scores.filter((s) => Date.parse(s.game.finishedAt) < latest));
  const rows = standings(scores).map((r) => ({
    ...r,
    prior: before.find((p) => p.player.steamId === r.player.steamId)?.rank,
  }));
  return {
    start,
    rows,
    matches,
    challenge: { name, target, unit },
    leaders: rows.filter((r) => r.rank === 1 && r.total > 0),
  };
}

export function championship(games: Game[], now: number) {
  const current = weekOf(new Date(now).toISOString());
  const grouped = new Map<string, Game[]>([[current, []]]);
  for (const game of games) {
    const start = weekOf(game.finishedAt);
    if (!start || Date.parse(game.finishedAt) > now) continue;
    const list = grouped.get(start) ?? [];
    list.push(game);
    grouped.set(start, list);
  }
  const weeks = [...grouped].sort(([a], [b]) => b.localeCompare(a)).map(([start, list]) => cupWeek(list, start));
  const completed = weeks.slice(1).filter((w) => w.leaders.length);
  const hall = players
    .flatMap((player) => {
      const titles = completed.filter((w) => w.leaders.some((l) => l.player.steamId === player.steamId));
      return titles.length ? [{ player, titles }] : [];
    })
    .sort((a, b) => b.titles.length - a.titles.length);
  return { weeks, hall, completed, current };
}
