import { players, type Player } from "../../data/players.ts";
import { row } from "../../data/hub.ts";
import { weekOf } from "../../data/edition.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import { seasons, divisions, threshold, monthOf } from "./ladder.ts";
import { timeline } from "./movement.ts";

export type Category = "Rivalries" | "Promotions" | "Trophies" | "Challenges";
type Item = {
  key: string;
  at: number;
  kind: Category;
  title: string;
  detail: string;
  href: string;
  rival?: Player;
};
const day = 86400000;
export const fresh = (at: number, now: number) => at >= now - 30 * day;
const stats = [
  ["total_kills", "kills"],
  ["dpr", "ADR"],
  ["total_hs_kills", "headshot kills"],
] as const;
const compare = (me: string, opp: string) => "#compare/" + me + "/" + opp;
const ladder = (id: string, month: string) => "#hub?tab=ranked&contender=" + id + "&month=" + month;

// Rotate all but the fixed first seat. Each pair gets the same opponent and metric.
export function weekly(games: Game[], player: Player, now: number) {
  const start = Date.parse(weekOf(new Date(now).toISOString()));
  const week = Math.floor(start / (7 * day));
  const wheel = players.slice(1);
  const offset = week % wheel.length;
  const order = [players[0], ...wheel.slice(offset), ...wheel.slice(0, offset)];
  const rival = order[order.length - 1 - order.findIndex((p) => p.steamId === player.steamId)];
  const [stat, label] = stats[week % stats.length];
  let wins = 0,
    losses = 0;
  const rounds = [];
  let rematch = false;
  let previous: { game: Game; a: number; b: number } | undefined;
  for (const game of games) {
    const time = Date.parse(game.finishedAt);
    if (time > now || wins === 2 || losses === 2) break;
    const a = row(game, player.steamId)?.[stat],
      b = row(game, rival.steamId)?.[stat];
    if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0 || a === b)
      continue;
    if (time < start) {
      rematch = b > a;
      previous = { game, a, b };
      continue;
    }
    if (a > b) wins++;
    else losses++;
    rounds.push({ game, a, b });
  }
  return { start, rival, rounds, rematch, previous, stat, label, wins, losses };
}

// Find the first instant in the next Oslo month, including daylight-saving changes.
function closeTime(month: string) {
  const [year, m] = month.split("-").map(Number);
  const utc = Date.UTC(year, m, 1);
  return monthOf(utc - 2 * 3600000) === month ? utc - 3600000 : utc - 2 * 3600000;
}
export function activity(games: Game[], player: Player, now: number) {
  const id = player.steamId;
  const all = seasons(games, now);
  const ordered = all
    .slice()
    .reverse()
    .flatMap((s) => s.list);
  const duel = weekly(ordered, player, now);
  const items: Item[] = [];
  for (const season of all) {
    const { month } = season;
    const me = season.board.find((r) => r.player.steamId === id)!;
    let wins = 0,
      streak = 0;
    const unlocked = new Set<string>();
    for (const { after, before, game, passed, lost, prior, rank } of timeline(season, id)) {
      const at = Date.parse(game.finishedAt);
      const detail = prior === rank ? "Squad #" + rank : "#" + prior + " → #" + rank;
      const href = ladder(id, month);
      if (lost.length)
        items.push({
          at,
          key: ["nupix:rank-alert", id, month, game.key].join(":"),
          kind: "Rivalries",
          title: lost.map((p) => p.name).join(", ") + " moved ahead",
          detail,
          href: compare(id, lost[0].steamId),
          rival: lost[0],
        });
      if (passed.length)
        items.push({
          at,
          key: "pass/" + game.key,
          kind: "Rivalries",
          title: "Passed " + passed.map((p) => p.name).join(", "),
          detail,
          href: compare(id, passed[0].steamId),
          rival: passed[0],
        });
      if (after === before) continue;
      if (after.result === "W") wins++;
      streak = after.result === "W" ? streak + 1 : 0;
      if (after.battle || (after.points === threshold && after.tier < divisions.length - 1))
        items.push({
          key: "series/" + game.key,
          at,
          kind: "Promotions",
          title: after.event,
          detail: divisions[after.tier] + " · " + after.points + " RP",
          href,
        });
      for (const [index, earned] of [streak >= 3, after.tier > 0, wins >= 10].entries()) {
        const trophy = me.trophies[index];
        if (earned && trophy.earned && !unlocked.has(trophy.title)) {
          unlocked.add(trophy.title);
          items.push({
            key: month + "/" + trophy.title,
            at,
            kind: "Trophies",
            title: trophy.title + " unlocked",
            detail: trophy.rule,
            href,
          });
        }
      }
    }
    const crown = me.trophies[3];
    if (crown.earned)
      items.push({
        key: month + "/crown",
        at: closeTime(month),
        kind: "Trophies",
        title: "Season crown",
        detail: month + " · #1 with " + me.wins + " wins",
        href: ladder(id, month),
      });
  }
  // Keep completed challenge rounds in the archive after each Monday reset.
  const weeks = new Map<number, Game[]>([[duel.start, []]]);
  for (const game of ordered) {
    const from = Date.parse(weekOf(game.finishedAt));
    if (!weeks.has(from)) weeks.set(from, []);
    weeks.get(from)!.push(game);
  }
  for (const [from, weekGames] of weeks) {
    const { rival, start, label, rounds } =
      from === duel.start ? duel : weekly(weekGames, player, from + 7 * day - 1);
    if (from !== duel.start && !rounds.length) continue;
    items.push({
      key: "week/" + start,
      at: start,
      kind: "Challenges",
      title: "Weekly rival · " + rival.name,
      detail: "First to two · " + label,
      rival,
      href: compare(id, rival.steamId),
    });
    let w = 0,
      l = 0;
    for (const { game, a, b } of rounds) {
      if (a > b) w++;
      else l++;
      items.push({
        key: "duel/" + game.key,
        at: Date.parse(game.finishedAt),
        kind: "Challenges",
        title:
          w === 2
            ? "Challenge won"
            : l === 2
              ? "Challenge lost"
              : "Round " + (w + l) + " · " + (a > b ? "Win" : "Loss"),
        detail: a + "–" + b + " " + label + " vs " + rival.name,
        rival,
        href: compare(id, rival.steamId),
      });
    }
  }
  return { items: items.sort((a, b) => b.at - a.at), duel };
}
