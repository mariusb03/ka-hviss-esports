import type { ArchivedStatMatch as Game } from "./match-stat-history.ts";
import { mean, performance as stats, row, won } from "./hub.ts";
import type { CompetitionPlayer } from "../replay/competition.ts";
import type { Motion, RoundEconomy } from "../replay/review.ts";
import { positionsAt } from "../replay/motion.ts";
const limit = (n: number) => Math.min(99, Math.max(1, Math.round(n)));
export function attributes(
  games: Game[],
  id: string,
  index: Record<string, readonly CompetitionPlayer[] | undefined>,
) {
  const s = stats(games, id, index);
  const recent = s.records.slice(0, 20);
  const form = stats(games.slice(0, 20), id, index);
  function avg(k: "flash_assist" | "leetify_rating" | "trade_kills_succeed" | "spray_accuracy") {
    const list = recent.flatMap(({ p }) => p[k] ?? []);
    return list.length >= 5 ? mean(list) : undefined;
  }
  const aim = avg("spray_accuracy"),
    flash = avg("flash_assist"),
    rating = avg("leetify_rating"),
    trade = avg("trade_kills_succeed");
  const items = [
    ["Spray", aim == null ? null : limit(aim * (aim <= 1 ? 160 : 1.6))],
    ["Utility", flash == null ? null : limit(45 + flash * 14)],
    ["Impact", rating == null ? null : limit(65 + rating * 600)],
    ["Teamwork", trade == null ? null : limit(40 + trade * 10)],
    ["Clutch", form.attempts >= 5 ? limit(40 + (90 * form.clutches) / form.attempts) : null],
    ["Consistency", form.sd != null && form.adr.length >= 5 ? limit(100 - form.sd * 1.5) : null],
  ] as const;
  const values = items.flatMap(([, v]) => v ?? []);
  const overall = values.length >= 3 ? limit(mean(values)!) : null;
  const count = (k: "multi5k" | "total_hs_kills" | "total_kills") =>
    s.records.reduce((a, r) => a + (r.p[k] ?? 0), 0);
  const totals = [
    ["Headshots", count("total_hs_kills"), [100, 500, 1000, 5000]],
    ["Clutches", s.clutches, [5, 25, 50, 100]],
    ["Aces", count("multi5k"), [1, 5, 10, 25]],
    ["Flash assists", s.records.reduce((n, r) => n + (r.p.flash_assist ?? 0), 0), [25, 100, 250, 500]],
    ["Wins", s.records.filter((r) => won(r.g)).length, [25, 100, 250, 500]],
  ] as const;
  const peak = Math.max(...s.adr);
  const edition = s.records.some((r) => r.p.multi5k && r.p.multi5k >= 2)
    ? "Legendary"
    : s.adr.length >= 5 && recent[0].p.dpr === peak && peak > 0
      ? "Record breaker"
      : rating != null && rating >= 0.03
        ? "In form"
        : "Standard";
  const dates = totals.map(([, , steps], i) => {
    let n = 0;
    const reached: string[] = [];
    for (const r of [...s.records].sort((a, b) => a.g.finishedAt.localeCompare(b.g.finishedAt))) {
      n += [r.p.total_hs_kills, r.demo?.clutchWins, r.p.multi5k, r.p.flash_assist, Number(won(r.g))][i] ?? 0;
      while (reached.length < steps.length && n >= steps[reached.length]) reached.push(r.g.finishedAt);
    }
    return reached;
  });
  return { items, overall, totals, edition, dates };
}
export function insight(m: Motion, id: number, economy?: RoundEconomy) {
  const player = m.players[id],
    death = m.deaths.find((d) => d.victim === id);
  const time = death ? Math.max(0, death.seconds * 1000 - 250) : undefined;
  let distance: number | undefined;
  if (time != null) {
    const visible = positionsAt(m, time),
      origin = visible.find((v) => v.id === id)?.at;
    const others = visible.filter((v) => v.id !== id && m.players[v.id].side === player.side);
    if (origin && others.length)
      distance = Math.round(
        Math.min(...others.map(({ at }) => Math.hypot(at[0] - origin[0], at[1] - origin[1], at[2] - origin[2]))),
      );
  }
  const kills = m.deaths.filter((d) => d.attacker === id && m.players[d.victim]?.side !== player.side);
  const spent = economy?.players.find((p) => p.name === player.name && p.side === player.side)?.spent;
  const clutch = kills.filter((k) =>
    m.players.every(
      (p, i) =>
        p.side !== player.side || i === id || m.deaths.some((d) => d.victim === i && d.seconds < k.seconds),
    ),
  ).length;
  const after = m.bomb ? kills.filter((k) => k.seconds * 1000 >= m.bomb!.ms).length : 0;
  return { distance, clutch, after, spent, kills: kills.length, time };
}
export function sessionTrend(games: Game[], id: string) {
  const sorted = games
    .filter((g) => row(g, id)?.dpr != null)
    .toSorted((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  const starts: number[] = [],
    late: number[] = [],
    hours: number[][] = [[], [], [], []];
  let n = 0,
    prev = 0;
  for (const g of sorted) {
    const date = new Date(g.finishedAt),
      v = row(g, id)!.dpr!;
    if (!Number.isFinite(+date)) continue;
    n = +date - prev <= 90 * 60000 ? n + 1 : 1;
    prev = +date;
    if (n === 1) starts.push(v);
    if (n >= 3) late.push(v);
    hours[Math.floor(date.getUTCHours() / 6)].push(v);
  }
  return { starts, late, hours };
}
