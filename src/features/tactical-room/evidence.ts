import { members } from "../../data/hub.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import { normalizeDemoName, type Motion, type Position } from "../../replay/review.ts";
import { nukeFloor, positionsAt } from "../../replay/motion.ts";
export type Sample = { motion: Motion; game: Game; round: number; key: string; winner?: string };
export type Side = "CT" | "T";
type Site = "A" | "B";
export type Moment = { key: string; round: number; ms: number; at: Position; label: string; side?: Side };
export const layers = ["Openings", "Kills", "Deaths", "Plants", "Utility", "Positions", "Routes"] as const;
export type Layer = (typeof layers)[number];
export function participants({ motion, game }: Sample, team: string[]) {
  const roster = members(game);
  return motion.players.flatMap((p, i) => {
    const name = normalizeDemoName(p.name);
    const hits = roster.filter((r) => normalizeDemoName(r.name) === name);
    if (
      !name ||
      hits.length !== 1 ||
      motion.players.filter((q) => normalizeDemoName(q.name) === name).length !== 1
    )
      return [];
    const id = hits[0].steam64_id;
    return !team.length || team.includes(id) ? [{ i, id, side: p.side }] : [];
  });
}
export function report(samples: Sample[], team: string[]) {
  const sides = { CT: { wins: 0, n: 0 }, T: { wins: 0, n: 0 } };
  const sites = {
    A: { CT: { wins: 0, n: 0 }, T: { wins: 0, n: 0 } },
    B: { CT: { wins: 0, n: 0 }, T: { wins: 0, n: 0 } },
  };
  const anchors = new Map<string, { A: number; B: number }>();
  const plants: Record<Site, Position[]> = { A: [], B: [] };
  const rows = samples.flatMap((s) => {
    const group = participants(s, team),
      side = group[0]?.side;
    if (!side || group.some((p) => p.side !== side) || participants(s, []).some((p) => p.side !== side)) return [];
    const bomb = s.motion.bomb;
    if (bomb?.site) plants[bomb.site].push(bomb.at);
    if (s.winner === "CT" || s.winner === "T") {
      for (const tally of [sides[side], bomb?.site && sites[bomb.site][side]]) {
        if (tally) {
          tally.n++;
          if (s.winner === side) tally.wins++;
        }
      }
    }
    return [{ s, group, side }];
  });
  for (const { s, group, side } of rows) {
    if (
      !s.motion.frames.length ||
      side !== "CT" ||
      s.motion.frames.at(-1)![0] < 12000 ||
      s.motion.frames[0][0] > 12000
    )
      continue;
    for (const { id, at } of positionsAt(s.motion, 12000)) {
      const player = group.find((p) => p.i === id);
      if (!player) continue;
      const distance = (site: Site) =>
        Math.min(
          ...plants[site].map((p) =>
            s.game.map === "de_nuke" && nukeFloor(p) !== nukeFloor(at)
              ? Infinity
              : Math.hypot(p[0] - at[0], p[1] - at[1]),
          ),
        );
      const a = distance("A"),
        b = distance("B");
      if (Math.min(a, b) > 850 || a === b) continue;
      const counts = anchors.get(player.id) ?? { A: 0, B: 0 };
      counts[a < b ? "A" : "B"]++;
      anchors.set(player.id, counts);
    }
  }
  const candidates = (["A", "B"] as const)
    .flatMap((site) =>
      Array.from(anchors, ([id, count]) => ({ site, id, n: count[site] })).filter((c) => c.n >= 3),
    )
    .sort((a, b) => b.n - a.n);
  const picks = candidates.filter((c) => c.site !== candidates[0].site && c.id !== candidates[0].id);
  const assignments = [candidates[0], picks[0]].filter(Boolean);
  return { sides, sites, rows, assignments, plants };
}
export function moments(s: Sample, team: string[], layer: Layer, who: string, side?: Side) {
  const m = s.motion;
  const events: Moment[] = [];
  const add = (ms: number, at: Position, label: string, side?: Side) =>
    events.push({ key: s.key, round: s.round, ms, at, label, side });
  if (layer === "Utility") {
    for (const u of m.utility ?? []) add(u.ms, u.at, u.kind);
    return events;
  }
  const group = participants(s, team);
  if (layer === "Plants") {
    const bomb = m.bomb;
    if (
      bomb &&
      group.length &&
      participants(s, []).every((p) => p.side === group[0].side) &&
      (!side || group[0].side === side)
    )
      add(bomb.ms, bomb.at, "Plant " + (bomb.site ?? ""), group[0].side);
    return events;
  }
  const focus = group.filter((p) => (!who || p.id === who) && (!side || side === p.side));
  const enemy = m.deaths.filter(
    (d) =>
      d.attacker != null &&
      m.players[d.attacker] &&
      m.players[d.victim] &&
      m.players[d.attacker].side !== m.players[d.victim].side,
  );
  const deaths =
    layer === "Openings"
      ? enemy
          .slice()
          .sort((a, b) => a.seconds - b.seconds)
          .slice(0, 1)
      : layer === "Kills"
        ? enemy
        : m.deaths;
  for (const d of deaths) {
    const actor = focus.find((p) => p.i === d.attacker),
      victim = focus.find((p) => p.i === d.victim);
    const target = layer === "Kills" ? actor : layer === "Deaths" ? victim : (actor ?? victim);
    if (!target || !d.at) continue;
    add(
      d.seconds * 1000,
      d.at,
      (target === victim ? "Lost · " : "Won · ") + m.players[target.i].name + " · " + d.weapon,
      target.side,
    );
  }
  return events;
}

// Limit recommendations to observed, attributable events with a known outcome.
export function drills(rows: ReturnType<typeof report>["rows"]) {
  const groups = new Map<string, { call: string; events: { s: Sample; ms: number; lost: boolean }[] }>();
  for (const { s, group, side } of rows) {
    if (s.winner !== "CT" && s.winner !== "T") continue;
    const lost = side !== s.winner;
    function add(label: string, call: string, ms: number) {
      const bucket = groups.get(label) ?? { call, events: [] };
      bucket.events.push({ s, ms, lost });
      groups.set(label, bucket);
    }
    const bomb = s.motion.bomb;
    if (bomb?.site)
      add(
        side + " · " + bomb.site + " after plant",
        side === "CT"
          ? "Wait for a second defender and flash the retake together."
          : "Set a crossfire and peek on the defuse tap.",
        bomb.ms,
      );
    const first = s.motion.deaths
      .filter(
        (d) =>
          d.attacker != null &&
          s.motion.players[d.attacker] &&
          s.motion.players[d.victim] &&
          s.motion.players[d.victim].side !== s.motion.players[d.attacker].side,
      )
      .sort((a, b) => a.seconds - b.seconds)[0];
    if (first && group.some((p) => p.i === first.victim))
      add(
        side + " · after losing first contact",
        side === "CT"
          ? "Fall back after contact and call for a supporting flash."
          : "Pair the entry with a trader before swinging.",
        first.seconds * 1000,
      );
  }
  return Array.from(groups, ([label, { call, events }]) => ({
    label,
    call,
    n: events.length,
    losses: events.filter((e) => e.lost),
  }))
    .filter((v) => v.n >= 3 && v.losses.length > v.n / 2)
    .sort((a, b) => b.losses.length - a.losses.length)
    .slice(0, 2);
}

export function flashReview(rows: ReturnType<typeof report>["rows"]) {
  const unique = new Map<string, { friends: number; foes: number; thrown: number }>();
  for (const { s, group } of rows) {
    for (const { id } of group) {
      const p = members(s.game).find((p) => p.steam64_id === id);
      if (
        p?.flashbang_hit_friend == null ||
        p.flashbang_hit_foe == null ||
        p.flashbang_thrown == null ||
        p.flashbang_thrown <= 0
      )
        continue;
      unique.set(s.key + ":" + id, {
        friends: p.flashbang_hit_friend,
        foes: p.flashbang_hit_foe,
        thrown: p.flashbang_thrown,
      });
    }
  }
  const stats = [...unique.values()];
  return stats.reduce(
    (a, b) => ({ friends: a.friends + b.friends, foes: a.foes + b.foes, thrown: a.thrown + b.thrown }),
    { friends: 0, foes: 0, thrown: 0 },
  );
}
