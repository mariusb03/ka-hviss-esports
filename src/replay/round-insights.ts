import type { ReviewRound } from "../data/match-review.ts";
import { normalizeDemoName, type Combatant, type Duel, type Round } from "./review.ts";

type Side = Combatant["side"];
type Advantage = { own: number; other: number; ms: number };
type Clutch = { opponents: number; ms: number; name: string };
export type RoundEvidence = {
  number: number;
  opening?: { side: Side; ms: number };
  advantage?: Partial<Record<Side, Advantage>>;
  clutch?: Clutch;
  pistol?: boolean;
  force?: Side[];
  plant?: number;
  plantAt?: [number, number, number];
  equipment?: Record<Side, number>;
};

const otherSide = (side: Side): Side => (side === "CT" ? "T" : "CT");
const sides = ["T", "CT"] as const;
const primaries = new Set([
  "ak47",
  "aug",
  "awp",
  "bizon",
  "famas",
  "g3sg1",
  "galilar",
  "m249",
  "m4a1",
  "m4a1_silencer",
  "mac10",
  "mag7",
  "mp5sd",
  "mp7",
  "mp9",
  "negev",
  "nova",
  "p90",
  "sawedoff",
  "scar20",
  "sg556",
  "ssg08",
  "ump45",
  "xm1014",
]);

function startingEquipment(round: Round): RoundEvidence["equipment"] {
  const loadouts = round.economy?.players ?? [];
  if (loadouts.length !== 10 || loadouts.some((player) => !Array.isArray(player.loadout))) return;
  const counts = { T: 0, CT: 0 };
  const equipped = { T: 0, CT: 0 };
  for (const player of loadouts) {
    counts[player.side]++;
    if (player.loadout!.some((item) => item.count > 0 && primaries.has(item.name))) equipped[player.side]++;
  }
  if (counts.T === 5 && counts.CT === 5) return equipped;
}

function purchases(round: Round, equipment: RoundEvidence["equipment"]): Pick<RoundEvidence, "pistol" | "force"> {
  const players = round.economy?.players;
  if (
    players?.length !== 10 ||
    players.filter((p) => p.side === "CT").length !== 5 ||
    players.filter((p) => p.side === "T").length !== 5
  )
    return {};
  if (players.every((p) => p.openingCash === 800)) return { pistol: true };
  if (!equipment) return {};
  const force = sides.filter((side) => {
    const team = players.filter((p) => p.side === side);
    if (
      equipment[side] >= 4 ||
      !team.every(
        (p) =>
          Number.isFinite(p.openingCash) &&
          p.openingCash! >= 0 &&
          Number.isFinite(p.cashAtLive) &&
          p.cashAtLive! >= 0 &&
          p.cashAtLive! <= p.openingCash!,
      )
    )
      return false;
    const budget = team.reduce((n, p) => n + p.openingCash!, 0);
    return (
      budget >= 6000 &&
      budget <= 16000 &&
      team.reduce((n, p) => n + p.openingCash! - p.cashAtLive!, 0) >= budget * 0.75 &&
      team.filter((p) => p.cashAtLive! <= 500).length >= 3
    );
  });
  return force.length ? { force } : {};
}

export function isEnemyDuel(duel: Duel) {
  return (
    Number.isFinite(duel.seconds) &&
    duel.seconds >= 0 &&
    duel.attacker.side !== duel.victim.side &&
    duel.weapon !== "world" &&
    duel.weapon !== "planted_c4"
  );
}

export function roundEvidence(round: Round): RoundEvidence {
  const firstDuel = round.duels.find(isEnemyDuel);
  const equipment = startingEquipment(round);
  const planted = round.motion?.bomb?.ms;
  const result: RoundEvidence = {
    number: round.number,
    equipment,
    ...purchases(round, equipment),
    ...(round.motion?.bomb?.at?.length === 3 &&
    round.motion.bomb.at.every(Number.isFinite) &&
    planted != null &&
    Number.isFinite(planted) &&
    planted >= 0
      ? { plantAt: round.motion.bomb.at }
      : {}),
    plant: planted !== undefined && Number.isFinite(planted) && planted >= 0 ? planted : undefined,
    opening: firstDuel ? { side: firstDuel.attacker.side, ms: Math.round(firstDuel.seconds * 1000) } : undefined,
  };
  const { motion } = round;
  const winner = round.economy?.winner;
  const first = motion?.frames[0];
  const last = motion?.frames.at(-1);
  if (!motion || !winner || !first || !last || first[0] > 250 || last[0] <= first[0]) return result;
  const [, ...firstPositions] = first;
  const [, ...lastPositions] = last;
  const start = new Set(firstPositions.map(([index]) => index));
  if (start.size !== first.length - 1 || start.size !== motion.players.length) return result;
  const alive = { T: new Set<number>(), CT: new Set<number>() };
  for (const index of start) {
    const player = motion.players[index];
    if (!player || (player.side !== "T" && player.side !== "CT")) return result;
    alive[player.side].add(index);
  }
  if (alive.T.size < 4 || alive.CT.size < 4 || alive.T.size > 5 || alive.CT.size > 5) return result;
  if (start.size !== 10) {
    const identity = (player: Pick<Combatant, "side" | "name">) =>
      `${player.side}:${normalizeDemoName(player.name)}`;
    const lineup = new Set(round.economy?.players.map(identity));
    if (lineup.size !== start.size || [...start].some((index) => !lineup.delete(identity(motion.players[index]))))
      return result;
  }
  const deaths = motion.deaths;
  const sampledAlive = new Set(lastPositions.map(([index]) => index));
  const sampledDeaths = new Set(
    deaths.filter((death) => death.seconds * 1000 <= last[0] + 0.5).map((death) => death.victim),
  );
  if (
    sampledAlive.size + sampledDeaths.size !== start.size ||
    [...sampledAlive].some((index) => !start.has(index) || sampledDeaths.has(index))
  )
    return result;

  const advantage: Partial<Record<Side, Advantage>> = {};
  let opening: RoundEvidence["opening"];
  let clutch: Clutch | undefined;
  let previousMs = 0;
  for (const death of deaths) {
    const ms = Math.round(death.seconds * 1000);
    if (
      ms < previousMs ||
      !start.has(death.victim) ||
      (death.attacker !== undefined && !start.has(death.attacker))
    )
      return result;
    if (ms > (motion.bomb?.result?.ms ?? last[0] + 250)) break;
    previousMs = ms;
    const victimSide = motion.players[death.victim].side;
    if (!alive[victimSide].delete(death.victim)) return result;
    const killer = death.attacker === undefined ? undefined : motion.players[death.attacker];
    if (
      !opening &&
      killer &&
      killer.side !== victimSide &&
      death.weapon !== "planted_c4" &&
      death.weapon !== "world"
    ) {
      opening = { side: killer.side, ms };
    }
    if (!alive.T.size || !alive.CT.size) continue;
    for (const side of sides) {
      const own = alive[side].size;
      const other = alive[otherSide(side)].size;
      const previous = advantage[side];
      if (own - other >= 2 && (!previous || own - other > previous.own - previous.other))
        advantage[side] = { own, other, ms };
    }
    const opponents = alive[otherSide(winner)].size;
    if (!clutch && alive[winner].size === 1 && opponents >= 2) {
      const [survivor] = alive[winner];
      clutch = { opponents, ms, name: motion.players[survivor].name };
    }
  }
  return {
    ...result,
    opening: opening ?? result.opening,
    advantage,
    clutch: alive[winner].size === 1 ? clutch : undefined,
  };
}

export const situationLabels = {
  pistol: "Pistol rounds",
  antiEco: "Against a low buy",
  force: "Likely force buys",
  plant: "After planting",
  retake: "CT after plant",
  recovery: "After losing the opener",
} as const;
export type Situation = keyof typeof situationLabels;
export function situations(item: RoundEvidence, side: Side): Situation[] {
  const found: Situation[] = [];
  if (item.pistol) found.push("pistol");
  if (item.force?.includes(side)) found.push("force");
  if (item.equipment && item.equipment[side] >= 4 && item.equipment[otherSide(side)] <= 1) found.push("antiEco");
  if (item.plant !== undefined) found.push(side === "T" ? "plant" : "retake");
  if (item.opening?.side === otherSide(side)) found.push("recovery");
  return found;
}

export const conversionNames = {
  opener: "After getting the opener",
  advantage: "After a 2-player lead",
  lowBuy: "On a low buy",
} as const;
type ConversionKind = keyof typeof conversionNames;
type Tally = { wins: number; rounds: number };
export const conversionKinds = Object.keys(conversionNames) as ConversionKind[];

export type ReviewMoment = {
  kind: "lost-lead" | "clutch" | "low-buy" | "opening";
  round: number;
  ms: number;
  side: Side;
  title: string;
  detail: string;
  priority: number;
  won: boolean;
};

export function roundInsights(evidence: readonly RoundEvidence[], results: readonly ReviewRound[]) {
  const tally = () => ({
    overall: { wins: 0, rounds: 0 },
    opener: { wins: 0, rounds: 0 },
    advantage: { wins: 0, rounds: 0 },
    lowBuy: { wins: 0, rounds: 0 },
  });
  const bySide = { T: tally(), CT: tally() };
  const moments: ReviewMoment[] = [];
  const known = new Map(evidence.map((item) => [item.number, item]));
  const record = (counts: Tally, won: boolean) => {
    counts.rounds++;
    if (won) counts.wins++;
  };

  for (const round of results) {
    const { number, side, winner } = round;
    if (!side || !winner) continue;
    const won = winner === "main";
    const item = known.get(number);
    const totals = bySide[side];
    const base = { round: number, side, won };
    record(totals.overall, won);
    if (item?.opening?.side === side) {
      record(totals.opener, won);
      if (!won)
        moments.push({
          ...base,
          kind: "opening",
          ms: item.opening.ms,
          priority: 1,
          title: "Opening pick, round lost",
          detail: "Nupix took the first opposing-player kill.",
        });
    }
    const advantage = item?.advantage?.[side];
    if (advantage) {
      record(totals.advantage, won);
      if (!won)
        moments.push({
          ...base,
          kind: "lost-lead",
          ms: advantage.ms,
          priority: 7 + advantage.own - advantage.other,
          title: `Lost a ${advantage.own}v${advantage.other}`,
          detail: "Watch how the biggest player advantage developed.",
        });
    }
    const equipment = item?.equipment;
    if (equipment && equipment[side] <= 1 && equipment[otherSide(side)] >= 4) {
      record(totals.lowBuy, won);
      if (won)
        moments.push({
          ...base,
          kind: "low-buy",
          ms: 0,
          priority: 7,
          title: "Low-buy upset",
          detail: `Nupix started with ${equipment[side]} primary weapons against ${equipment[otherSide(side)]}.`,
        });
    }
    if (won && item?.clutch) {
      const { opponents, ms, name } = item.clutch;
      moments.push({
        ...base,
        kind: "clutch",
        ms,
        priority: 6 + opponents,
        title: `Won a 1v${opponents}`,
        detail: name,
      });
    }
  }

  return { bySide, moments: moments.sort((a, b) => b.priority - a.priority || a.round - b.round) };
}

export function debriefMoments(moments: readonly ReviewMoment[], limit = 4) {
  const rounds = new Set<number>();
  const best: ReviewMoment[] = [];
  for (const m of moments.toSorted((a, b) => b.priority - a.priority || a.round - b.round)) {
    if (best.length >= limit) break;
    if (rounds.has(m.round)) continue;
    rounds.add(m.round);
    best.push(m);
  }
  return best;
}

export function roundMomentLink(id: string, round: number, ms: number) {
  return `#review-${id}/rounds/${round}?at=${Math.max(0, Math.round(ms))}`;
}
