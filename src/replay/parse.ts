import { lostAdvantage } from "./highlight-impact.ts";
import { DemoReader, EntityMode, type Player } from "cs2parser/browser";
import {
  motionVersion,
  recordDuel,
  type Combatant,
  type Frame,
  type Motion,
  type Position,
  type Review,
  type Round,
} from "./review.ts";
import { captureUtility } from "./utility.ts";
import { captureEconomy } from "./economy.ts";
import { captureHighlightEvidence, type RecordingRoundEvidence } from "./highlight-evidence.ts";
import { captureMatchEvents } from "./match-events.ts";

function combatant(player: Player | null | undefined): Combatant | null {
  if (!player || (player.teamNumber !== 2 && player.teamNumber !== 3)) return null;
  return {
    id: player.isBot || !player.steamId || player.steamId === "0" ? `slot-${player.userSlot}` : player.steamId,
    name: player.name || `Player ${player.userSlot + 1}`,
    side: player.teamNumber === 2 ? "T" : "CT",
  };
}

function position(player: Player): Position | undefined {
  const at = player.position;
  if (at && Number.isFinite(at.x) && Number.isFinite(at.y) && Number.isFinite(at.z)) {
    return [Math.round(at.x), Math.round(at.y), Math.round(at.z)];
  }
}

export async function parseReplay(
  file: Blob,
  progress: (percent: number) => void,
  recordingRounds?: Map<number, RecordingRoundEvidence>,
  aliases?: ReadonlyMap<string, string>,
): Promise<Review> {
  const header = await DemoReader.parseHeaderAsync(file);
  if (!header?.demo_file_stamp?.startsWith("PBDEMS2")) {
    throw new Error("Choose an extracted CS2 .dem replay.");
  }
  const parser = new DemoReader({ entities: EntityMode.GAMEPLAY });
  const roundEconomy = captureEconomy(parser, combatant);
  const rounds = new Map<number, Round>();
  let current: Round | undefined;
  let ended: { round: Round; tick: number } | undefined;
  let liveAt = 0;
  const liveRound = () => (current ? { number: current.number, seconds: parser.currentTime - liveAt } : undefined);
  const evidence = recordingRounds && captureHighlightEvidence(parser, combatant, recordingRounds, liveRound);
  const matchEvents = captureMatchEvents(parser, combatant, liveRound, Boolean(recordingRounds));
  let lastPercent = -1;
  let motion: Motion | undefined;
  const lastHealth = new Map<number, number>();
  const playerIndices = new Map<string, number>();
  const lastPositions = new Map<number, Position>();
  let nextSample = 0;
  const utility = captureUtility(parser, () =>
    current && motion ? { motion, ms: Math.max(0, Math.round((parser.currentTime - liveAt) * 1000)) } : undefined,
  );
  function playerIndex(player: Combatant, track: Motion) {
    const key = `${player.id}:${player.side}`;
    const index = playerIndices.get(key);
    if (index !== undefined) return index;
    const next = track.players.length;
    track.players.push({ name: player.name, side: player.side });
    playerIndices.set(key, next);
    return next;
  }
  parser.on("progress", (bytes) => {
    const percent = Math.min(99, Math.floor((bytes / file.size) * 100));
    if (percent === lastPercent) return;
    lastPercent = percent;
    progress(percent);
  });
  parser.gameEvents.on("round_freeze_end", () => {
    const rules = parser.gameRules;
    current = undefined;
    ended = undefined;
    if (!rules || rules.isWarmup) return;
    const number = rules.roundsPlayed + 1;
    // A restarted round supersedes its earlier attempt.
    for (const previous of rounds.keys()) if (previous >= number) rounds.delete(previous);
    motion = { players: [], frames: [], deaths: [] };
    lastHealth.clear();
    playerIndices.clear();
    lastPositions.clear();
    utility.reset();
    nextSample = 0;
    current = { number, duels: [], motion };
    rounds.set(number, current);
    liveAt = parser.currentTime;
    evidence?.start(number);
    matchEvents.start(number);
  });
  parser.gameEvents.on("round_end", (event) => {
    if (current) {
      evidence?.finish(current.number, event.winner, parser.currentTime - liveAt);
      ended = { round: current, tick: parser.currentTick };
    }
    current = undefined;
  });
  parser.gameEvents.on("round_prestart", () => {
    current = undefined;
    ended = undefined;
  });
  parser.on("tickend", () => {
    if (!current || !motion || parser.gameRules?.roundsPlayed !== current.number - 1) return;
    const ms = Math.max(0, Math.round((parser.currentTime - liveAt) * 1000));
    if (ms < nextSample) return;
    nextSample = ms + 125;
    const frame: Frame = [ms];
    const directions: (number | null)[] = [];
    for (const player of parser.playerControllers) {
      if (!player.isAlive || !player.isConnected) continue;
      const participant = combatant(player);
      const at = position(player);
      if (!participant || !at) continue;
      const index = playerIndex(participant, motion);
      const hp = player.health;
      if (Number.isInteger(hp) && hp > 0 && hp <= 100 && lastHealth.get(index) !== hp) {
        (motion.health ??= []).push([ms, index, hp]);
        lastHealth.set(index, hp);
      }
      lastPositions.set(index, at);
      frame.push([index, ...at]);
      const yaw = player.eyeAngles?.yaw;
      directions.push(yaw != null && Number.isFinite(yaw) ? Math.round(yaw) : null);
    }
    (motion.facing ??= []).push(directions);
    motion.frames.push(frame);
    utility.sample(ms);
  });
  parser.gameEvents.on("player_death", (event) => {
    const round = current ?? (ended?.tick === parser.currentTick ? ended.round : undefined);
    if (!round || parser.gameRules?.isWarmup) return;
    const attacker = combatant(event.attackerPlayer);
    const victim = combatant(event.player);
    const seconds = parser.currentTime - liveAt;
    if (motion && victim) {
      const victimIndex = playerIndex(victim, motion);
      motion.deaths.push({
        seconds,
        victim: victimIndex,
        attacker: attacker ? playerIndex(attacker, motion) : undefined,
        weapon: event.weapon,
        at: (event.player && position(event.player)) || lastPositions.get(victimIndex),
      });
    }
    if (attacker && victim) {
      const duel = { seconds, attacker, victim, weapon: event.weapon };
      evidence?.style(round.number, duel, event);
      recordDuel(round, duel);
    }
  });
  const result = await parser.parseDemo(file.stream());
  if (result.status !== "complete")
    throw new Error("This replay is incomplete. Download the full demo and try again.");
  if (!rounds.size) throw new Error("No live competitive rounds were found in this replay.");
  evidence?.complete();
  for (const round of rounds.values()) {
    round.economy = roundEconomy(round.number);
    const captured = recordingRounds?.get(round.number);
    if (captured) {
      captured.reverse = matchEvents.reverseMoments(round.number);
      const collapse = lostAdvantage(round);
      if (
        collapse &&
        !captured.reverse.some(
          (m) => m.player.id === collapse.player.id && Math.abs(m.seconds - collapse.seconds) < 3,
        ) &&
        captured.failedClutch?.player.id !== collapse.player.id
      )
        captured.reverse.push(collapse);
    }
  }
  return {
    map: header.map_name || "Unknown map",
    motionVersion,
    rounds: Array.from(rounds.values()),
    matchStats: matchEvents.summarize(aliases),
  };
}
