import type { Round } from "./review.ts";

export type DuelMoment = {
  round: number;
  ms: number;
  won: boolean;
  weapon: string;
};
export type OpponentRecord = { id: string; name: string; wins: number; losses: number; events: DuelMoment[] };

export function buildHeadToHead(rounds: readonly Round[]) {
  const players = new Map<string, { name: string; opponents: Map<string, OpponentRecord> }>();
  for (const round of rounds) {
    for (const { attacker, victim, seconds, weapon } of round.duels) {
      if (attacker.id === victim.id || attacker.side === victim.side || !Number.isFinite(seconds) || seconds < 0)
        continue;
      for (const [player, rival, won] of [
        [attacker, victim, true],
        [victim, attacker, false],
      ] as const) {
        let entry = players.get(player.id);
        if (!entry) {
          entry = { name: player.name, opponents: new Map() };
          players.set(player.id, entry);
        }
        let record = entry.opponents.get(rival.id);
        if (!record) {
          record = { id: rival.id, name: rival.name, wins: 0, losses: 0, events: [] };
          entry.opponents.set(rival.id, record);
        }
        if (won) record.wins++;
        else record.losses++;
        record.events.push({ round: round.number, ms: Math.ceil(seconds * 1000), won, weapon });
      }
    }
  }
  return [...players]
    .map(([id, player]) => ({
      id,
      name: player.name,
      opponents: [...player.opponents.values()].sort(
        (a, b) =>
          b.wins + b.losses - (a.wins + a.losses) ||
          b.wins - b.losses - (a.wins - a.losses) ||
          a.name.localeCompare(b.name),
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
