import { liveOdds } from "./live-odds.ts";
import type { Round, Duel, Combatant } from "./review.ts";

export function playImpact(round: Round, kills: Duel[]) {
  const motion = round.motion;
  const side = kills[0].attacker.side;
  const odds =
    motion?.deaths && motion.frames && motion.players?.length === 10
      ? liveOdds(motion, round.economy, { side })
      : null;
  const first = kills[0].seconds * 1000;
  const bomb = motion?.bomb;
  const won = round.economy?.winner;
  const own = side === "CT" ? odds?.ctSpent : odds?.tSpent;
  const other = side === "CT" ? odds?.tSpent : odds?.ctSpent;
  // Credit only the player's own elimination timestamps, never the result or a simultaneous plant.
  const times = new Set(kills.map((k) => Math.ceil(k.seconds * 1000)));
  const swing = odds?.points.reduce((sum, p) => {
    if (!times.has(p.ms) || p.confirmed || p.ms === bomb?.ms || p.ms === bomb?.result?.ms) return sum;
    const deaths = motion!.deaths.filter((d) => Math.ceil(d.seconds * 1000) === p.ms);
    const credited = kills.filter((k) => Math.ceil(k.seconds * 1000) === p.ms).length;
    return sum + Math.max(0, p.change) * Math.min(1, credited / Math.max(1, deaths.length));
  }, 0);
  return {
    swing: swing == null ? undefined : Math.min(100, Math.round(swing)),
    won: won ? won === side : undefined,
    underbuy:
      (own != null && other != null && other >= 14000 && own < other * 0.5 && odds!.points[0].round < 45) ||
      undefined,
    late: (bomb != null && first >= bomb.ms + 30000 && first < bomb.ms + 40000) || undefined,
    headshots: kills.filter((k) => k.headshot).length,
  };
}

export function standoutPair(round: Round, kills: Duel[], balance?: { opponents: number; teammates: number }) {
  if (kills.every((k) => k.style === "grenade")) return true;
  const [a, b] = kills;
  const gap = b.seconds - a.seconds;
  const { swing, won, headshots } = playImpact(round, kills);
  const deficit = balance ? balance.opponents - balance.teammates : 0;
  if (deficit >= 2 && won && (swing == null || swing >= 25)) return true;
  if (swing != null && swing < 25) return false;
  return (
    (gap <= 1.2 && headshots === 2) ||
    (gap <= 0.65 && headshots >= 1) ||
    (won && (swing ?? 0) >= 40 && (gap <= 3 || deficit > 0))
  );
}

// Return the lead-in for the replay. A late return is inferred from movement,
// never from smoke coverage or an assumption about player intent.
export function ninjaStart(round: Round, player: Combatant, from: number, end: number) {
  const m = round.motion;
  if (!m?.bomb || !m.frames || !m.players) return;
  const {
    ms: plant,
    at: [x, y, z],
  } = m.bomb;
  const ct = m.players.findIndex((p) => p.side === "CT" && p.name === player.name);
  let close: number | undefined,
    away = false,
    returned = false;
  for (const [ms, ...positions] of m.frames) {
    if (ms < plant || ms > end * 1000) continue;
    let nearby = false,
      dist = Infinity;
    for (const [i, px, py, pz] of positions) {
      if (m.deaths?.some((d) => d.victim === i && d.seconds * 1000 <= ms)) continue;
      const distance = Math.hypot(px - x, py - y);
      if (i === ct) dist = distance;
      if (m.players[i]?.side === "T" && distance <= 650 && Math.abs(pz - z) <= 110) nearby = true;
    }
    if (ms >= from * 1000 && nearby) return from;
    if (ms > from * 1000 || !Number.isFinite(dist)) continue;
    if (!away && nearby && dist <= 300) close = ms;
    if (close != null && dist >= 550) away = true;
    if (away && !nearby && dist <= 150) returned = true;
  }
  if (returned && close != null && end * 1000 - plant >= 36500 && end * 1000 - plant <= 40500) return close / 1000;
}

export function lostAdvantage(round: Round) {
  const final = round.duels.at(-1);
  const side = final?.victim.side;
  if (!final || !side || !round.motion || round.economy?.winner !== final.attacker.side) return;
  const odds = liveOdds(round.motion, round.economy, { side });
  const loss = odds?.points.find((p) => p.ms === Math.ceil(final.seconds * 1000));
  if (!loss || loss.round !== 0 || loss.confirmed) return;
  const peak = odds?.points.findLast(
    (p) => p.ms < loss.ms && p.round >= 90 && (side === "CT" ? p.ct - p.t : p.t - p.ct) >= 2,
  );
  if (!peak) return;
  return {
    player: final.victim,
    kind: "collapse" as const,
    seconds: final.seconds,
    firstShot: Math.max(peak.ms / 1000, final.seconds - 10),
  };
}
