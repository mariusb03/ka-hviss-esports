import { isEnemyDuel, roundEvidence } from "../../replay/round-insights.ts";
import type { Round, Motion, Position } from "../../replay/review.ts";
import { roundSpend } from "../../replay/round-spend.ts";

export function breakdown(round: Round, motion: Motion) {
  const evidence = roundEvidence({ ...round, motion });
  const duels = round.duels.filter(isEnemyDuel);
  const kills = duels.map((d) => {
    const ms = Math.ceil(d.seconds * 1000);
    const at = motion.deaths.find(
      (death) => Math.ceil(death.seconds * 1000) === ms && motion.players[death.victim]?.name === d.victim.name,
    )?.at;
    return { ms, at, duel: d };
  });
  const { bomb } = motion;
  const winner = round.economy?.winner;
  const spend = round.economy && roundSpend(round.economy);
  const finish = bomb?.result;
  const moments: { ms: number; at?: Position; label: string; detail: string; side?: string }[] = kills.map(
    ({ ms, at, duel: d }, i) => ({
      ms,
      at,
      side: d.attacker.side,
      label: d.attacker.name + " → " + d.victim.name,
      detail: [
        i === 0 ? "Opening duel" : "",
        d.weapon.replaceAll("_", " "),
        d.style || (d.headshot ? "Headshot" : ""),
        d.delay != null ? "Trade " + d.delay.toFixed(1) + "s" : "",
      ]
        .filter(Boolean)
        .join(" · "),
    }),
  );
  if (bomb) {
    moments.push({
      ms: bomb.ms,
      at: bomb.at,
      label: "Bomb planted",
      detail: bomb.site ? "Site " + bomb.site : "Objective",
      side: "T",
    });
    if (finish)
      moments.push({
        ms: finish.ms,
        at: bomb.at,
        label: "Bomb " + finish.kind,
        detail: bomb.site ? "Site " + bomb.site : "Objective",
        side: finish.kind === "defused" ? "CT" : "T",
      });
  }
  moments.sort((a, b) => a.ms - b.ms);
  const last = kills.at(-1);
  const clutch = evidence.clutch;
  const spotlight = clutch
    ? {
        label: clutch.name + " · 1v" + clutch.opponents + " clutch",
        ms: clutch.ms,
        at: motion.deaths.find((d) => Math.round(d.seconds * 1000) === clutch.ms)?.at,
      }
    : finish
      ? { label: "Bomb " + finish.kind + (bomb?.site ? " · " + bomb.site : ""), ms: finish.ms, at: bomb?.at }
      : last && kills.length > 1
        ? { label: "Final duel · " + last.duel.attacker.name, ms: last.ms, at: last.at }
        : undefined;
  return {
    moments,
    winner,
    spend,
    spotlight,
    opening: duels[0],
    kills: kills.length,
    trades: duels.filter((d) => d.delay != null).length,
    pistol: evidence.pistol,
  };
}
