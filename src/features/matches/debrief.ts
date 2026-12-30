import { ids, mean, row } from "../../data/hub.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import { lookupReplayRow, type ExtraStatLine } from "../../data/extra-match-stats.ts";
import type { CompetitionPlayer } from "../../replay/competition.ts";
import type { ReviewRound } from "../../data/match-review.ts";
import { normalizeDemoName } from "../../replay/review.ts";
import type { ImpactEvent } from "./player-impact.ts";
import { roundOdds } from "./probability.ts";

export function enrich<T extends ExtraStatLine>(line: T, current?: Game) {
  const match = current && row(current, line.steam64_id);
  if (!match) return line;
  return {
    ...line,
    dpr: line.dpr ?? match.dpr,
    leetify_rating: line.leetify_rating ?? match.leetify_rating,
    flash_assist: line.flash_assist ?? match.flash_assist,
    trade_kills_succeed: line.trade_kills_succeed ?? match.trade_kills_succeed,
  };
}
export function previous(history: Game[], id: string, steam: string) {
  const current = history.find((g) => ids(g).includes(id));
  if (!current?.mode) return [];
  const aliases = new Set(ids(current));
  return history
    .filter(
      (g) =>
        g.mode === current.mode &&
        !ids(g).some((k) => aliases.has(k)) &&
        Date.parse(g.finishedAt) < Date.parse(current.finishedAt),
    )
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
    .flatMap((g) => {
      const stats = row(g, steam);
      return stats ? [{ stats, g }] : [];
    })
    .slice(0, 20);
}
export const measures = [
  ["dpr", "ADR", 1],
  ["leetify_rating", "Leetify", 100],
  ["total_kills", "Kills", 1],
  ["flash_assist", "Flash assists", 1],
] as const;
export function form(line: ExtraStatLine, past: ReturnType<typeof previous>) {
  return measures.flatMap(([key, label, factor]) => {
    const v = line[key];
    if (v == null || !Number.isFinite(v)) return [];
    const values = past
      .flatMap(({ stats }) => {
        const n = stats[key];
        return n != null && Number.isFinite(n) ? [n * factor] : [];
      })
      .reverse();
    const avg = values.length >= 3 ? mean(values) : undefined;
    const now = v * factor;
    return [
      {
        key,
        label,
        now,
        avg,
        values,
        delta: avg == null ? undefined : Math.round((now - avg) * 10) / 10,
        best: values.length >= 5 && now > Math.max(...values),
      },
    ];
  });
}
export function mission(line: ExtraStatLine) {
  if (line.flash_assist === 0)
    return {
      key: "flash_assist",
      target: 1,
      title: "Set up one flash assist",
      tip: "Call the pop flash before your entry swings. Throw from cover and let them take first contact.",
    } as const;
  if (line.trade_kills_succeed === 0)
    return {
      key: "trade_kills_succeed",
      target: 1,
      title: "Trade one teammate",
      tip: "Follow the entry close enough to see the same angle. Swing on contact.",
    } as const;
  if (line.dpr != null && Number.isFinite(line.dpr)) {
    const target = Math.max(60, Math.min(100, Math.ceil(line.dpr / 10) * 10));
    return {
      key: "dpr",
      target,
      title: "Reach " + target + " ADR",
      tip: "Plan a grenade for the first contested choke. Keep a second angle ready after contact.",
    } as const;
  }
  if (line.flash_assist != null)
    return {
      key: "flash_assist",
      target: 2,
      title: "Set up two flash assists",
      tip: "Pair up before each buy. Save a second flash for the site take or retake.",
    } as const;
}
export function partner(line: ExtraStatLine, others: ExtraStatLine[], index: readonly CompetitionPlayer[]) {
  const me = lookupReplayRow(line, index);
  if (!me || ![2, 3].includes(line.initial_team_number)) return;
  const traded = (r: CompetitionPlayer, victim: string) =>
    r.exchanges?.find((e) => normalizeDemoName(e.victim) === normalizeDemoName(victim))?.avenged ?? 0;
  return others
    .flatMap((p) => {
      if (p.steam64_id === line.steam64_id || p.initial_team_number !== line.initial_team_number) return [];
      const mate = lookupReplayRow(p, index);
      if (!mate || mate === me) return [];
      const mine = traded(me, mate.name),
        theirs = traded(mate, me.name);
      return mine + theirs ? [{ mate: p, mine, theirs, total: mine + theirs }] : [];
    })
    .sort((a, b) => b.total - a.total)[0];
}
type Play = Omit<ImpactEvent, "kind"> & { kind: ImpactEvent["kind"] | "Untraded" };
export function tape(
  events: ImpactEvent[],
  untraded: [number, number][],
  rounds: ReviewRound[],
  initial: number,
  own?: number,
  other?: number,
) {
  const odds = roundOdds(rounds, initial, own, other);
  const plays: Play[] = [
    ...events,
    ...untraded.map(
      ([round, ms]): Play => ({
        round,
        ms,
        kind: "Untraded",
        title: "Untraded death",
        detail: "No return kill within five seconds.",
      }),
    ),
  ];
  const weights = { Clutch: 5, Multikill: 4, Opening: 3, Trade: 2, Untraded: 1 };
  const ranked = plays
    .flatMap((p) => {
      const result = rounds.find((r) => r.number === p.round);
      if (!result?.side || !result.winner) return [];
      const point = odds?.find((v) => v.round === p.round);
      return [
        {
          ...p,
          side: result.side,
          won: result.winner === "main",
          change: point?.change,
          before: point?.before,
          after: point?.after,
        },
      ];
    })
    .sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) || weights[b.kind] - weights[a.kind]);
  const picks: typeof ranked = [];
  function add(p: (typeof ranked)[number] | undefined) {
    if (p && !picks.some((q) => q.round === p.round) && picks.length < 3) picks.push(p);
  }
  add(ranked[0]);
  add(
    ranked.find((p) => p.kind !== "Untraded" && p.won && p.round !== ranked[0].round) ??
      ranked.find((p) => p.kind !== "Untraded" && p.round !== ranked[0].round),
  );
  add(ranked.find((p) => p.kind === "Untraded" && !p.won && p.round !== ranked[0].round));
  for (const p of ranked) if (!picks.some((q) => q.kind === p.kind)) add(p);
  ranked.forEach(add);
  return picks;
}
