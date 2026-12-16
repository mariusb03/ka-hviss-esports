import type { DemoReader, EntityMode, Player } from "cs2parser/browser";
import type { Combatant, ReplayPlayerStats } from "./review.ts";
import type { ReverseKind, WhiffStats } from "./video-format.ts";
import { trackWhiffs } from "./whiffs.ts";

export type ReverseMoment = {
  player: Combatant;
  seconds: number;
  kind: ReverseKind;
  affected?: number;
  whiff?: WhiffStats;
  deathAt?: number;
  firstShot?: number;
};
type Flash = { thrower: Combatant; seconds: number; team: Map<string, number>; enemy: boolean; deathAt?: number };
type RoundEvents = {
  rows: Map<string, ReplayPlayerStats>;
  moments: ReverseMoment[];
  flashes: Flash[];
  damage: { from: string; to: Combatant; amount: number }[];
  latestFlash: Map<string, Flash>;
};

const emptyStats = (name: string, initialSide: Combatant["side"]): ReplayPlayerStats => ({
  name,
  initialSide,
  teamKills: 0,
  teamDamage: 0,
  teamFlashes: 0,
  selfFlashes: 0,
  selfEliminations: 0,
  fallDeaths: 0,
});
const counters = [
  "teamKills",
  "teamDamage",
  "teamFlashes",
  "selfFlashes",
  "selfEliminations",
  "fallDeaths",
] as const;

export function captureMatchEvents(
  parser: DemoReader<typeof EntityMode.GAMEPLAY>,
  combatant: (player: Player | null | undefined) => Combatant | null,
  current: () => { number: number; seconds: number } | undefined,
  collectReverse: boolean,
) {
  const rounds = new Map<number, RoundEvents>();
  const selfBlindUntil = new Map<string, number>();
  const falls = new Map<string, number>();
  const dryFires = new Map<string, number>();
  const whiffs = collectReverse ? trackWhiffs() : undefined;

  function active() {
    const sample = current();
    const round = sample && rounds.get(sample.number);
    if (sample && round) return { round, seconds: Math.max(0, sample.seconds) };
  }

  function row(round: RoundEvents, player: Combatant) {
    let stats = round.rows.get(player.id);
    if (!stats) {
      stats = emptyStats(player.name, player.side);
      round.rows.set(player.id, stats);
    }
    return stats;
  }

  function mark(round: RoundEvents, player: Combatant, seconds: number, kind: ReverseKind) {
    if (collectReverse) round.moments.push({ player, seconds, kind });
  }

  parser.gameEvents.on("player_hurt", (event) => {
    const context = active();
    const attacker = combatant(event.attackerPlayer);
    const victim = combatant(event.player);
    if (!context || !attacker || !victim || attacker.id === victim.id || !(event.dmg_health > 0)) return;
    if (attacker.side === victim.side) {
      const amount = Math.min(100, event.dmg_health);
      row(context.round, attacker).teamDamage += amount;
      context.round.damage.push({ from: attacker.id, to: victim, amount });
    }
    if (event.weapon) whiffs?.hurt(attacker.id, victim, event.weapon, context.seconds, event.dmg_health);
  });

  parser.gameEvents.on("player_falldamage", (event) => {
    const context = active();
    const victim = combatant(event.player);
    if (context && victim) falls.set(victim.id, context.seconds);
  });

  if (whiffs) {
    parser.gameEvents.on("weapon_fire", (event) => {
      const context = active();
      const player = combatant(event.player);
      if (context && player && event.weapon)
        whiffs.fire(player.id, event.weapon, {
          seconds: context.seconds,
          position: event.player?.position,
          yaw: event.player?.eyeAngles?.yaw,
        });
    });
    parser.gameEvents.on("weapon_fire_on_empty", (event) => {
      const context = active();
      const player = combatant(event.player);
      if (context && player) dryFires.set(player.id, context.seconds);
    });
    const interrupt = (event: { player?: Player | null }) => {
      const player = combatant(event.player);
      if (player) whiffs.interrupt(player.id);
    };
    parser.gameEvents.on("weapon_reload", interrupt);
    parser.gameEvents.on("item_equip", interrupt);
  }

  parser.gameEvents.on("player_blind", (event) => {
    const context = active();
    const thrower = combatant(event.attackerPlayer);
    const victim = combatant(event.player);
    const duration = event.blind_duration;
    if (!context || !thrower || !victim || !(duration > 0)) return;
    const { round, seconds } = context;
    if (thrower.id === victim.id) {
      row(round, thrower).selfFlashes++;
      if (duration >= 1.25)
        selfBlindUntil.set(thrower.id, Math.max(selfBlindUntil.get(thrower.id) ?? 0, seconds + duration));
      return;
    }
    if (thrower.side === victim.side) row(round, thrower).teamFlashes++;
    if (!collectReverse) return;
    // Entity IDs can be reused. Hits from one grenade detonation share an ID and arrive together.
    const key = `${thrower.id}:${event.entityid}`;
    let flash = round.latestFlash.get(key);
    if (!flash || seconds - flash.seconds > 0.2) {
      flash = { thrower, seconds, team: new Map(), enemy: false };
      round.latestFlash.set(key, flash);
      round.flashes.push(flash);
    }
    if (thrower.side !== victim.side && duration >= 0.5) flash.enemy = true;
    if (thrower.side === victim.side && duration >= 1) flash.team.set(victim.id, seconds + duration);
  });

  parser.gameEvents.on("player_death", (event) => {
    const context = active();
    const victim = combatant(event.player);
    if (!context || !victim) return;
    const { round, seconds } = context;
    const attacker = combatant(event.attackerPlayer);
    const weapon = (event.weapon || "").replace(/^weapon_/, "");
    if (collectReverse && attacker && attacker.side !== victim.side) {
      const flash = round.flashes.findLast(
        (f) => f.seconds <= seconds && (f.team.get(victim.id) ?? -1) >= seconds,
      );
      if (flash) flash.deathAt = seconds;
    }
    const isFall =
      weapon === "fall" ||
      weapon === "falling" ||
      ((!attacker || attacker.id === victim.id) && seconds - (falls.get(victim.id) ?? -Infinity) <= 0.15);
    if (isFall) {
      row(round, victim).fallDeaths++;
      mark(round, victim, seconds, "fall-death");
    } else if (attacker?.id === victim.id || weapon === "suicide") {
      row(round, victim).selfEliminations++;
      mark(round, victim, seconds, "self-elimination");
    } else if (attacker?.side === victim.side) {
      row(round, attacker).teamKills++;
      mark(round, attacker, seconds, "teamkill");
    } else if (attacker) {
      const whiff = whiffs?.finish(victim, attacker, seconds, event.attackerPlayer?.position);
      if (weapon.startsWith("knife") || weapon === "bayonet") mark(round, victim, seconds, "knifed");
      else if (weapon === "taser" || weapon === "zeus") mark(round, victim, seconds, "tased");
      else if ((selfBlindUntil.get(victim.id) ?? -1) > seconds) mark(round, victim, seconds, "self-flashed");
      else if (whiff)
        round.moments.push({
          player: victim,
          seconds,
          kind: "whiff",
          firstShot: whiff.firstShot,
          whiff: whiff.stats,
        });
      else if (seconds - (dryFires.get(victim.id) ?? -Infinity) <= 0.8) mark(round, victim, seconds, "dry-fire");
    }
  });

  return {
    start(number: number) {
      for (const previous of rounds.keys()) if (previous >= number) rounds.delete(previous);
      const round: RoundEvents = { rows: new Map(), moments: [], damage: [], flashes: [], latestFlash: new Map() };
      rounds.set(number, round);
      selfBlindUntil.clear();
      falls.clear();
      dryFires.clear();
      whiffs?.reset();
      for (const player of parser.playerControllers) {
        const member = player.isConnected && combatant(player);
        if (member) row(round, member);
      }
    },
    summarize(aliases?: ReadonlyMap<string, string>): ReplayPlayerStats[] {
      const totals = new Map<string, ReplayPlayerStats>();
      for (const round of rounds.values()) {
        for (const [id, stats] of round.rows) {
          const total = totals.get(id) ?? emptyStats(aliases?.get(id) || stats.name, stats.initialSide);
          for (const counter of counters) total[counter] += stats[counter];
          for (const hit of round.damage) {
            if (hit.from !== id) continue;
            const name = aliases?.get(hit.to.id) || hit.to.name;
            const entries = (total.damageByTeammate ??= []);
            const prev = entries.find((e) => e.name === name);
            if (prev) prev.damage += hit.amount;
            else entries.push({ name, damage: hit.amount });
          }
          totals.set(id, total);
        }
      }
      return [...totals.values()];
    },
    reverseMoments(number: number) {
      const round = rounds.get(number);
      if (!round) return [];
      const teamFlashes: ReverseMoment[] = round.flashes
        .filter((flash) => !flash.enemy && flash.team.size >= 2 && flash.deathAt !== undefined)
        .map((flash) => ({
          player: flash.thrower,
          seconds: flash.seconds,
          kind: "team-flash",
          affected: flash.team.size,
          deathAt: flash.deathAt,
        }));
      return [...round.moments, ...teamFlashes].sort((a, b) => a.seconds - b.seconds);
    },
  };
}
