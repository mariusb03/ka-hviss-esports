import { premierSeasonForMatch } from "../../data/leaderboard-periods.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import type { ExtraStatLine } from "../../data/extra-match-stats.ts";
import { members, weekStart, won } from "../../data/hub.ts";
import { honors } from "../../data/honors.ts";
import { players } from "../../data/players.ts";

export function display(n: number, compare?: number) {
  const rounded = Number(n.toFixed(1));
  return compare !== undefined && compare !== n && Number(compare.toFixed(1)) === rounded ? n : rounded;
}
export const metrics = [
  ["total_kills", "Kills", "Heavy hitter", 25],
  ["dpr", "ADR", "Triple digits", 100],
  ["total_hs_kills", "Headshots", "Laser sight", 12],
  ["mvps", "Round MVPs", "Spotlight", 5],
  ["trade_kills_succeed", "Trade kills", "Back up", 4],
  ["flash_assist", "Flash assists", "Light show", 3],
] as const;
const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
export const week = 7 * 86400000;

export function collection(games: Game[], id: string) {
  const mine = games
    .flatMap((game) => {
      const line = game.stats.find((r) => r.steam64_id === id);
      return line && Number.isFinite(Date.parse(game.finishedAt)) ? [{ game, line }] : [];
    })
    .sort((a, b) => Date.parse(a.game.finishedAt) - Date.parse(b.game.finishedAt));
  const records = metrics.map(([field, label, title, target]) => {
    let best: { game: Game; value: number } | undefined;
    let unlock: Game | undefined;
    let count = 0;
    for (const { game, line } of mine) {
      const value = line[field];
      if (!valid(value)) continue;
      count++;
      if (!best || value > best.value) best = { game, value };
      if (value >= target && !unlock) unlock = game;
    }
    return { label, title, target, best, count, unlock };
  });
  const badges = records.map(({ label, title, target, best, unlock }) => ({
    label: title,
    goal: label + " in one match",
    target,
    value: best?.value ?? 0,
    earned: !!unlock,
    unlock,
    rarity: target === 100 || target === 25 ? "Epic" : "Rare",
    available: !!best,
  }));
  const career = honors(
    mine.map((r) => r.game),
    id,
    [],
    null,
  )
    .filter((award) => ["First star", "Sharp eye", "Full house", "Season sweep"].includes(award.label))
    .map((award) => ({
      ...award,
      unlock: undefined,
      available: mine.some(({ game, line }) => {
        if (award.label === "Season sweep" && !premierSeasonForMatch(game)) return false;
        return valid(
          line[award.label === "First star" ? "mvps" : award.label === "Sharp eye" ? "total_hs_kills" : "multi5k"],
        );
      }),
    }));
  return { badges: [...badges, ...career], records };
}

export function missions(games: Game[], now: Date) {
  const start = Date.parse(weekStart(now));
  const teams = games.flatMap((game) => {
    const date = Date.parse(game.finishedAt);
    if (!(date >= start && date < start + week && date <= now.getTime())) return [];
    const rows = members(game);
    const side = rows[0]?.initial_team_number;
    if (rows.length < 2 || !side || rows.some((r) => r.initial_team_number !== side)) return [];
    return [{ game, rows }];
  });
  const lines = teams.flatMap((t) => t.rows);
  const sum = (field: "flash_assist" | "total_kills" | "total_hs_kills" | "trade_kills_succeed") =>
    lines.reduce((n, line) => n + (valid(line[field]) ? line[field] : 0), 0);
  const goals = [
    { title: "Take three", unit: "team wins", value: teams.filter((t) => won(t.game)).length, target: 3 },
    { title: "Flash mob", unit: "flash assists", value: sum("flash_assist"), target: 12 },
    {
      title: "Road trip",
      unit: "different maps",
      value: new Set(teams.map((t) => t.game.map).filter(Boolean)).size,
      target: 4,
    },
    { title: "Crossfire", unit: "trade kills", value: sum("trade_kills_succeed"), target: 20 },
    { title: "Bullseye", unit: "headshots", value: sum("total_hs_kills"), target: 75 },
    { title: "Full send", unit: "squad kills", value: sum("total_kills"), target: 200 },
  ];
  const scored = teams.flatMap(({ game }) => (game.teamScore ? [game.teamScore] : []));
  const rotation = Math.floor(start / week) % goals.length;
  return {
    start,
    played: teams.length,
    wins: scored.filter(([a, b]) => a > b).length,
    losses: scored.filter(([a, b]) => a < b).length,
    draws: scored.filter(([a, b]) => a === b).length,
    contributors: players.filter((p) => lines.some((l) => l.steam64_id === p.steamId)),
    goals: [0, 2, 3].map((i) => {
      const index = (rotation + i) % goals.length;
      const ids = new Set(
        teams.flatMap(({ game, rows }) =>
          rows
            .filter(
              (r) =>
                [won(game), r.flash_assist, game.map, r.trade_kills_succeed, r.total_hs_kills, r.total_kills][
                  index
                ],
            )
            .map((r) => r.steam64_id),
        ),
      );
      return { ...goals[index], ids };
    }),
  };
}

export function spotlight(rows: ExtraStatLine[]) {
  const roster = players.flatMap((player) => {
    const row = rows.find((r) => r.steam64_id === player.steamId);
    return row ? [{ player, row }] : [];
  });
  return metrics.flatMap(([field, label]) => {
    const measured = roster.flatMap(({ player, row }) =>
      valid(row[field]) ? [{ player, value: row[field] }] : [],
    );
    const max = Math.max(...measured.map((r) => r.value));
    if (!(max > 0)) return [];
    return [{ label, value: max, leaders: measured.filter((r) => r.value === max).map((r) => r.player) }];
  });
}

// Compare against earlier games only. A debut, tie or missing measurement is not a new record.
export function recordBreakers(history: Game[], id: string) {
  const current = history.find((g) => g.id === id || g.previousIds?.includes(id));
  if (!current) return [];
  const prior = history.filter((g) => Date.parse(g.finishedAt) < Date.parse(current.finishedAt));
  return players.flatMap((player) => {
    const row = current.stats.find((r) => r.steam64_id === player.steamId);
    if (!row) return [];
    const records = collection(prior, player.steamId).records;
    return metrics.flatMap(([field, label], i) => {
      const best = records[i].best;
      const value = row[field];
      return best && valid(value) && value > best.value ? [{ player, label, value, previous: best.value }] : [];
    });
  });
}
