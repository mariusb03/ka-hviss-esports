import { DemoReader, EntityMode, type Player } from "cs2parser/browser";
import { recordDuel, type Combatant, type Review, type Round } from "./review.ts";

function combatant(player: Player | null | undefined): Combatant | null {
  if (!player || (player.teamNumber !== 2 && player.teamNumber !== 3)) return null;
  return {
    id: player.isBot || !player.steamId || player.steamId === "0" ? `slot-${player.userSlot}` : player.steamId,
    name: player.name || `Player ${player.userSlot + 1}`,
    side: player.teamNumber === 2 ? "T" : "CT",
  };
}

export async function parseReplay(file: Blob, progress: (percent: number) => void): Promise<Review> {
  const header = await DemoReader.parseHeaderAsync(file);
  if (!header?.demo_file_stamp?.startsWith("PBDEMS2")) {
    throw new Error("Choose an extracted CS2 .dem replay.");
  }
  const parser = new DemoReader({ entities: EntityMode.GAMEPLAY });
  const rounds = new Map<number, Round>();
  let current: Round | undefined;
  let liveAt = 0;
  let lastPercent = -1;
  parser.on("progress", bytes => {
    const percent = Math.min(99, Math.floor(bytes / file.size * 100));
    if (percent === lastPercent) return;
    lastPercent = percent;
    progress(percent);
  });
  parser.gameEvents.on("round_freeze_end", () => {
    const rules = parser.gameRules;
    current = undefined;
    if (!rules || rules.isWarmup) return;
    const number = rules.roundsPlayed + 1;
    // A restarted round supersedes its earlier attempt.
    for (const previous of rounds.keys()) if (previous >= number) rounds.delete(previous);
    current = { number, duels: [] };
    rounds.set(number, current);
    liveAt = parser.currentTime;
  });
  parser.gameEvents.on("round_end", () => { current = undefined; });
  parser.gameEvents.on("round_prestart", () => { current = undefined; });
  parser.gameEvents.on("player_death", event => {
    const rules = parser.gameRules;
    if (!current || !rules || rules.isWarmup || rules.roundsPlayed + 1 !== current.number) return;
    const attacker = combatant(event.attackerPlayer);
    const victim = combatant(event.player);
    if (attacker && victim) {
      recordDuel(current, { seconds: parser.currentTime - liveAt, attacker, victim, weapon: event.weapon });
    }
  });
  const result = await parser.parseDemo(file.stream());
  if (result.status !== "complete") throw new Error("This replay is incomplete. Download the full demo and try again.");
  if (!rounds.size) throw new Error("No live competitive rounds were found in this replay.");
  return { map: header.map_name || "Unknown map", rounds: Array.from(rounds.values()) };
}
