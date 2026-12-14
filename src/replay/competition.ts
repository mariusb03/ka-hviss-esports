import { tradeWindowSeconds, normalizeDemoName, type Combatant, type Motion, type Round } from "./review.ts";

export type CompetitionPlayer = {
  name: string;
  initialSide: Combatant["side"];
  openingWins: number;
  openingLosses: number;
  clutchWins: number;
  kast?: { credited: number; rounds: number };
  sampledHealth?: boolean;
  flawlessAces?: number;
  oneHpLosses?: number;
  defuseSurvivals?: number;
  spendKills?: number;
  spent?: number;
};

type CompetitionRound = { economy?: Round["economy"]; motion?: Motion };

export function summarizeReplayCompetition(rounds: readonly CompetitionRound[]): CompetitionPlayer[] | undefined {
  if (!rounds.length) return;
  const players = new Map<string, CompetitionPlayer>();
  const ambiguous = new Set<string>();

  for (const { motion, economy } of rounds) {
    const firstFrame = motion?.frames[0];
    const winner = economy?.winner;
    if (!motion || !firstFrame || !winner) return;
    const [startMs, ...positions] = firstFrame;
    if (startMs > 250) return;

    const alive = { CT: new Set<number>(), T: new Set<number>() };
    const lineup = new Set<number>();
    const names = new Set<string>();
    for (const [index] of positions) {
      const member = motion.players[index];
      if (!member) return;
      const name = normalizeDemoName(member.name);
      if (!name || lineup.has(index)) return;
      lineup.add(index);
      alive[member.side].add(index);
      if (names.has(name)) ambiguous.add(name);
      names.add(name);
      if (!players.has(name))
        players.set(name, {
          name: member.name,
          initialSide: member.side,
          openingWins: 0,
          openingLosses: 0,
          clutchWins: 0,
        });
    }
    if (!alive.CT.size || !alive.T.size || motion.players.length !== lineup.size) return;

    const statsFor = (index: number) => players.get(normalizeDemoName(motion.players[index].name))!;
    const solo = new Set<number>();
    function markSoloPlayers() {
      if (!alive.CT.size || !alive.T.size) return;
      if (alive.CT.size === 1) solo.add(alive.CT.values().next().value!);
      if (alive.T.size === 1) solo.add(alive.T.values().next().value!);
    }
    let opened = false;
    markSoloPlayers();
    for (const { victim, attacker, weapon } of motion.deaths) {
      if (!lineup.has(victim) || (attacker !== undefined && !lineup.has(attacker))) return;
      const victimSide = motion.players[victim].side;
      if (!alive[victimSide].delete(victim)) continue;
      if (
        !opened &&
        attacker !== undefined &&
        motion.players[attacker].side !== victimSide &&
        weapon !== "planted_c4" &&
        weapon !== "world"
      ) {
        statsFor(attacker).openingWins++;
        statsFor(victim).openingLosses++;
        opened = true;
      }
      markSoloPlayers();
    }

    // If the sampled survivors disagree with the death log, someone may have disconnected.
    const [latestMs, ...latestPositions] = motion.frames.at(-1)!;
    const latestAlive = new Set(latestPositions.map(([index]) => index));
    const diedByLatest = new Set(
      motion.deaths.filter((death) => death.seconds * 1000 <= latestMs + 0.5).map((death) => death.victim),
    );
    if (
      latestAlive.size + diedByLatest.size !== lineup.size ||
      [...latestAlive].some((index) => !lineup.has(index) || diedByLatest.has(index))
    )
      return;

    for (const index of lineup) {
      const p = motion.players[index],
        stats = statsFor(index);
      const kills = motion.deaths.filter((d) => d.attacker === index && motion.players[d.victim].side !== p.side);
      const wallet = economy?.players?.find((r) => r.name === p.name && r.side === p.side);
      if (wallet && [wallet.assists, wallet.kills, wallet.deaths].every((n) => Number.isInteger(n) && n >= 0)) {
        const death = motion.deaths.find((d) => d.victim === index);
        const traded =
          death?.attacker != null &&
          motion.players[death.attacker].side !== p.side &&
          motion.deaths.some(
            (d) =>
              d.victim === death.attacker &&
              d.attacker !== undefined &&
              d.attacker !== index &&
              motion.players[d.attacker].side === p.side &&
              d.seconds >= death.seconds &&
              d.seconds - death.seconds <= tradeWindowSeconds,
          );
        const kast = (stats.kast ??= { credited: 0, rounds: 0 });
        kast.rounds++;
        if (kills.length > 0 || wallet.assists > 0 || !death || traded) kast.credited++;
      }
      if (wallet?.spent != null && wallet.spent >= 0) {
        stats.spendKills = (stats.spendKills ?? 0) + kills.length;
        stats.spent = (stats.spent ?? 0) + wallet.spent;
      }
      if (winner === "CT" && alive.CT.has(index) && motion.bomb?.result?.kind === "defused")
        stats.defuseSurvivals = (stats.defuseSurvivals ?? 0) + 1;
      const samples = motion.health?.filter(([, id]) => id === index);
      if (!samples?.length) continue;
      stats.sampledHealth = true;
      if (
        new Set(kills.map((k) => k.victim)).size >= 5 &&
        alive[p.side].has(index) &&
        samples[0][0] <= 250 &&
        samples.every(([, , hp]) => hp === 100)
      )
        stats.flawlessAces = (stats.flawlessAces ?? 0) + 1;
    }
    const [survivor] = alive[winner];
    const last = motion.deaths.at(-1);
    if (
      last &&
      alive[winner].size === 1 &&
      last.attacker === survivor &&
      solo.has(survivor) &&
      solo.has(last.victim) &&
      motion.players[last.victim].side !== winner &&
      motion.health?.findLast(([ms, id]) => id === survivor && ms <= last.seconds * 1000)?.[2] === 1
    ) {
      const lost = statsFor(last.victim);
      lost.oneHpLosses = (lost.oneHpLosses ?? 0) + 1;
    }
    if (alive[winner].size === 1 && solo.has(survivor)) statsFor(survivor).clutchWins++;
  }

  for (const p of players.values()) if (p.kast?.rounds !== rounds.length) delete p.kast;
  return [...players].flatMap(([name, player]) => (ambiguous.has(name) ? [] : [player]));
}
