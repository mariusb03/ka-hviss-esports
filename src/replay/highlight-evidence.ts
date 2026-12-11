import type { DemoReader, EntityMode, Player } from "cs2parser/browser";
import type { Combatant, Duel } from "./review.ts";
import type { ReverseMoment } from "./match-events.ts";

type Clutch = { player: Combatant; opponents: number; from: number; to: number };
type ClutchAttempt = Omit<Clutch, "to"> & { kills: number[]; fights: number[] };
type FailedClutch = ClutchAttempt & { to: number };

export type RecordingRoundEvidence = {
  tick: number;
  endSeconds?: number;
  clutch?: Clutch;
  failedClutch?: FailedClutch;
  reverse?: ReverseMoment[];
};

const tapWeapons = new Set([
  "ak47", "m4a1", "m4a1_silencer", "famas", "galilar", "aug", "sg556",
  "glock", "hkp2000", "usp_silencer", "p250", "deagle", "revolver", "tec9", "fiveseven", "elite", "cz75a",
]);
const grenadeWeapons = new Set(["hegrenade", "inferno", "molotov", "incgrenade", "flashbang", "smokegrenade", "decoy"]);
const normalizeWeapon = (weapon: string) => weapon.replace(/^weapon_/, "");

export function captureHighlightEvidence(
  parser: DemoReader<typeof EntityMode.GAMEPLAY>,
  combatant: (player: Player | null | undefined) => Combatant | null,
  rounds: Map<number, RecordingRoundEvidence>,
  current: () => { number: number; seconds: number } | undefined,
) {
  const alive = new Map<string, Combatant>();
  const lastShot = new Map<string, { weapon: string; tick: number; previousTick?: number }>();
  const clutches = new Map<Combatant["side"], ClutchAttempt>();
  let failed: FailedClutch | undefined;
  let ended: { number: number; seconds: number; tick: number; winner?: Combatant["side"] } | undefined;
  let seeded = false;
  function seed() {
    if (seeded) return;
    for (const player of parser.playerControllers) {
      if (!player.isConnected || !player.isAlive) continue;
      const member = combatant(player);
      if (member) alive.set(member.id, member);
    }
    seeded = [...alive.values()].some(player => player.side === "T") && [...alive.values()].some(player => player.side === "CT");
    if (!seeded) alive.clear();
  }
  parser.on("tickend", () => { if (current()) seed(); });
  parser.gameEvents.on("weapon_fire", event => {
    if (!current() || !event.weapon) return;
    const player = combatant(event.player);
    if (!player) return;
    lastShot.set(player.id, {
      weapon: normalizeWeapon(event.weapon), tick: parser.currentTick, previousTick: lastShot.get(player.id)?.tick,
    });
  });
  parser.gameEvents.on("player_hurt", event => {
    const sample = current();
    const attacker = combatant(event.attackerPlayer);
    const victim = combatant(event.player);
    if (!sample || !attacker || !victim || attacker.side === victim.side ||
        !alive.has(attacker.id) || !alive.has(victim.id) || !(event.dmg_health > 0)) return;
    for (const player of [attacker, victim]) {
      const attempt = clutches.get(player.side);
      if (attempt?.player.id === player.id) attempt.fights.push(sample.seconds);
    }
  });

  function confirmLoss() {
    if (!ended?.winner || !failed || ended.winner === failed.player.side) return;
    const round = rounds.get(ended.number);
    if (round) round.failedClutch = failed;
  }

  parser.gameEvents.on("player_death", event => {
    // Some demos deliver the decisive death after round_end in the same tick.
    const sample = current() ?? (ended?.tick === parser.currentTick ? ended : undefined);
    const victim = combatant(event.player);
    if (!sample || !victim || !alive.delete(victim.id)) return;
    const { seconds } = sample;
    const attacker = combatant(event.attackerPlayer);
    const sides = {
      CT: [...alive.values()].filter(player => player.side === "CT"),
      T: [...alive.values()].filter(player => player.side === "T"),
    };
    if (attacker && attacker.side !== victim.side && alive.has(attacker.id)) {
      const winningAttempt = clutches.get(attacker.side);
      if (winningAttempt?.player.id === attacker.id) winningAttempt.kills.push(seconds);
      const losingAttempt = clutches.get(victim.side);
      if (losingAttempt?.player.id === victim.id && sides[victim.side].length === 0 && sides[attacker.side].length === 1 &&
          losingAttempt.kills.length === losingAttempt.opponents - 1) {
        failed = { ...losingAttempt, to: seconds };
        confirmLoss();
      }
    }
    for (const side of ["CT", "T"] as const) {
      const opponents = sides[side === "CT" ? "T" : "CT"].length;
      if (sides[side].length === 1 && opponents >= 2 && !clutches.has(side)) {
        clutches.set(side, { player: sides[side][0], opponents, from: seconds, kills: [], fights: [] });
      }
    }
  });

  return {
    start(number: number) {
      for (const previous of rounds.keys()) if (previous >= number) rounds.delete(previous);
      rounds.set(number, { tick: parser.currentTick });
      alive.clear();
      clutches.clear();
      lastShot.clear();
      failed = undefined;
      ended = undefined;
      seeded = false;
      seed();
    },
    finish(number: number, winner: number, seconds: number) {
      const round = rounds.get(number);
      if (!round) return;
      round.endSeconds = seconds;
      const side = winner === 2 ? "T" : winner === 3 ? "CT" : undefined;
      ended = { number, seconds, tick: parser.currentTick, winner: side };
      const clutch = side && clutches.get(side);
      if (clutch && alive.has(clutch.player.id)) {
        round.clutch = { player: clutch.player, opponents: clutch.opponents, from: clutch.from, to: seconds };
      }
      confirmLoss();
    },
    style(id: string, event: {
      weapon: string; noscope: boolean; thrusmoke: boolean; penetrated: number; headshot: boolean; dmg_health: number;
    }): Duel["style"] {
      const weapon = normalizeWeapon(event.weapon || "");
      if (weapon.startsWith("knife") || weapon === "bayonet") return "knife";
      if (grenadeWeapons.has(weapon)) return "grenade";
      if (event.noscope) return "no-scope";
      if (event.thrusmoke) return "through-smoke";
      if (event.penetrated > 0) return "wallbang";
      const shot = lastShot.get(id);
      if (event.headshot && event.dmg_health >= 100 && tapWeapons.has(weapon) && shot?.weapon === weapon &&
          parser.currentTick - shot.tick <= 12 && (shot.previousTick === undefined || shot.tick - shot.previousTick >= 50)) {
        return "one-tap";
      }
    },
  };
}
