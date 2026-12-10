export const tradeWindowSeconds = 5;

export type Combatant = { id: string; name: string; side: "CT" | "T" };
export type Duel = {
  seconds: number;
  attacker: Combatant;
  victim: Combatant;
  weapon: string;
  tradedVictim?: string;
  delay?: number;
};
export type Round = { number: number; duels: Duel[] };
export type Review = { map: string; rounds: Round[] };
export type WorkerUpdate =
  | { type: "progress"; percent: number }
  | { type: "complete"; review: Review }
  | { type: "error"; message: string };

export function recordDuel(round: Round, duel: Duel) {
  if (duel.attacker.side === duel.victim.side || duel.attacker.id === duel.victim.id) return;
  // Credit the most recent teammate death to this opponent, within this round.
  const traded = round.duels.findLast(previous =>
    previous.attacker.id === duel.victim.id &&
    previous.victim.side === duel.attacker.side &&
    duel.seconds >= previous.seconds &&
    duel.seconds - previous.seconds <= tradeWindowSeconds
  );
  if (traded) {
    duel.tradedVictim = traded.victim.name;
    duel.delay = duel.seconds - traded.seconds;
  }
  round.duels.push(duel);
}
