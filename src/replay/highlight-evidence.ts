import type { DemoReader, EntityMode, Player } from "cs2parser/browser";
import type { Combatant, Duel } from "./review.ts";
import type { ReverseMoment } from "./match-events.ts";

type Clutch = { player: Combatant; opponents: number; from: number; to: number };
type ClutchAttempt = Omit<Clutch, "to"> & { kills: number[]; fights: number[] };
type FailedClutch = ClutchAttempt & { to: number };
type RoundElimination = { seconds: number; side: Combatant["side"] };
type TacticalPlay = {
  player: Combatant;
  kind: "ninja-defuse" | "flash-setup";
  from: number;
  moments: number[];
  affected: number;
  alone?: boolean;
};
type Shot = { weapon: string; tick: number };
type TapRound = {
  shots: Map<string, Shot[]>;
  candidates: { duel: Duel; tick: number; weapon: string; style: Duel["style"] }[];
};
type FlashSetup = { player: Combatant; from: number; detonated: number; moments: number[] };

export type RecordingRoundEvidence = {
  tick: number;
  endSeconds?: number;
  clutch?: Clutch;
  failedClutch?: FailedClutch;
  reverse?: ReverseMoment[];
  openingAlive?: Record<Combatant["side"], number>;
  eliminations?: RoundElimination[];
  tactical?: TacticalPlay[];
};

const tapWeapons = new Set([
  "ak47",
  "m4a1",
  "m4a1_silencer",
  "famas",
  "galilar",
  "aug",
  "sg556",
  "glock",
  "hkp2000",
  "usp_silencer",
  "p250",
  "deagle",
  "revolver",
  "tec9",
  "fiveseven",
  "elite",
  "cz75a",
]);
const grenadeWeapons = new Set([
  "hegrenade",
  "inferno",
  "molotov",
  "incgrenade",
  "flashbang",
  "smokegrenade",
  "decoy",
]);
const normalizeWeapon = (weapon: string) => weapon.replace(/^weapon_/, "");

export function isSingleShot(shots: readonly Shot[], tick: number, weapon: string) {
  const nearby = shots.filter(
    (shot) => shot.weapon === weapon && shot.tick >= tick - 50 && shot.tick <= tick + 25,
  );
  return nearby.length === 1 && Math.abs(nearby[0].tick - tick) <= 4;
}

export function captureHighlightEvidence(
  parser: DemoReader<typeof EntityMode.GAMEPLAY>,
  combatant: (player: Player | null | undefined) => Combatant | null,
  rounds: Map<number, RecordingRoundEvidence>,
  current: () => { number: number; seconds: number } | undefined,
) {
  const alive = new Map<string, Combatant>();
  const tapRounds = new Map<number, TapRound>();
  const clutches = new Map<Combatant["side"], ClutchAttempt>();
  const flashThrows = new Map<string, number>();
  const flashRounds = new Map<number, FlashSetup[]>();
  const latestFlash = new Map<string, FlashSetup>();
  const blinded = new Map<string, { setup: FlashSetup; until: number }>();
  const defuses = new Map<string, number>();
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
    seeded =
      [...alive.values()].some((player) => player.side === "T") &&
      [...alive.values()].some((player) => player.side === "CT");
    if (!seeded) alive.clear();
    const sample = current();
    const round = sample && rounds.get(sample.number);
    if (seeded && round) {
      const ct = [...alive.values()].filter((player) => player.side === "CT").length;
      round.openingAlive = { CT: ct, T: alive.size - ct };
    }
  }
  parser.on("tickend", () => {
    if (current()) seed();
  });
  parser.gameEvents.on("weapon_fire", (event) => {
    const sample = current() ?? (ended && parser.currentTick - ended.tick <= 25 ? ended : undefined);
    if (!sample || !event.weapon) return;
    const player = combatant(event.player);
    const tap = tapRounds.get(sample.number);
    const weapon = normalizeWeapon(event.weapon);
    if (!player || !tap || !weapon) return;
    const shots = tap.shots.get(player.id) ?? [];
    shots.push({ weapon, tick: parser.currentTick });
    tap.shots.set(player.id, shots);
  });
  parser.gameEvents.on("grenade_thrown", (event) => {
    const sample = current();
    const player = combatant(event.player);
    if (sample && player && normalizeWeapon(event.weapon || "") === "flashbang")
      flashThrows.set(player.id, sample.seconds);
  });
  parser.gameEvents.on("player_blind", (event) => {
    const sample = current();
    const thrower = combatant(event.attackerPlayer);
    const victim = combatant(event.player);
    if (!sample || !thrower || !victim || thrower.side === victim.side || !(event.blind_duration >= 1.1)) return;
    const key = `${thrower.id}:${event.entityid}`;
    let setup = latestFlash.get(key);
    if (!setup || sample.seconds - setup.detonated > 0.15) {
      const throwTime = flashThrows.get(thrower.id);
      setup = {
        player: thrower,
        from: throwTime !== undefined && sample.seconds - throwTime <= 4 ? throwTime : sample.seconds,
        detonated: sample.seconds,
        moments: [],
      };
      latestFlash.set(key, setup);
      flashRounds.get(sample.number)?.push(setup);
    }
    blinded.set(victim.id, { setup, until: sample.seconds + event.blind_duration });
  });
  parser.gameEvents.on("bomb_begindefuse", (event) => {
    const sample = current();
    const player = combatant(event.player);
    if (sample && player) defuses.set(player.id, sample.seconds);
  });
  parser.gameEvents.on("bomb_abortdefuse", (event) => {
    const player = combatant(event.player);
    if (player) defuses.delete(player.id);
  });
  parser.gameEvents.on("bomb_defused", (event) => {
    const sample = current() ?? (ended?.tick === parser.currentTick ? ended : undefined);
    const player = combatant(event.player);
    if (!sample || player?.side !== "CT" || !alive.has(player.id)) return;
    const from = defuses.get(player.id);
    const enemies = [...alive.values()].filter((other) => other.side === "T").length;
    const alone = alive.size - enemies === 1;
    if (from !== undefined && from < sample.seconds && enemies > 0) {
      rounds.get(sample.number)?.tactical?.push({
        player,
        kind: "ninja-defuse",
        from,
        moments: [sample.seconds],
        affected: enemies,
        alone,
      });
    }
  });
  parser.gameEvents.on("player_hurt", (event) => {
    const sample = current();
    const attacker = combatant(event.attackerPlayer);
    const victim = combatant(event.player);
    if (
      !sample ||
      !attacker ||
      !victim ||
      attacker.side === victim.side ||
      !alive.has(attacker.id) ||
      !alive.has(victim.id) ||
      !(event.dmg_health > 0)
    )
      return;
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

  parser.gameEvents.on("player_death", (event) => {
    // Some demos deliver the decisive death after round_end in the same tick.
    const sample = current() ?? (ended?.tick === parser.currentTick ? ended : undefined);
    const victim = combatant(event.player);
    if (!sample || !victim || !alive.delete(victim.id)) return;
    const { seconds } = sample;
    const attacker = combatant(event.attackerPlayer);
    rounds.get(sample.number)?.eliminations?.push({ seconds, side: victim.side });
    const flash = blinded.get(victim.id);
    const assister = combatant(event.assisterPlayer);
    if (
      attacker &&
      attacker.side !== victim.side &&
      event.assistedflash &&
      flash &&
      flash.until >= seconds &&
      assister?.id === flash.setup.player.id
    )
      flash.setup.moments.push(seconds);
    const sides = {
      CT: [...alive.values()].filter((player) => player.side === "CT"),
      T: [...alive.values()].filter((player) => player.side === "T"),
    };
    if (attacker && attacker.side !== victim.side && alive.has(attacker.id)) {
      const winningAttempt = clutches.get(attacker.side);
      if (winningAttempt?.player.id === attacker.id) winningAttempt.kills.push(seconds);
      const losingAttempt = clutches.get(victim.side);
      if (
        losingAttempt?.player.id === victim.id &&
        sides[victim.side].length === 0 &&
        sides[attacker.side].length === 1 &&
        losingAttempt.kills.length === losingAttempt.opponents - 1
      ) {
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
      for (const previous of tapRounds.keys()) if (previous >= number) tapRounds.delete(previous);
      for (const previous of flashRounds.keys()) if (previous >= number) flashRounds.delete(previous);
      rounds.set(number, { tick: parser.currentTick, eliminations: [], tactical: [] });
      tapRounds.set(number, { shots: new Map(), candidates: [] });
      flashRounds.set(number, []);
      alive.clear();
      clutches.clear();
      flashThrows.clear();
      latestFlash.clear();
      blinded.clear();
      defuses.clear();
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
    style(
      round: number,
      duel: Duel,
      event: {
        weapon: string;
        noscope: boolean;
        thrusmoke: boolean;
        penetrated: number;
        headshot: boolean;
        dmg_health: number;
      },
    ) {
      const weapon = normalizeWeapon(event.weapon || "");
      if (event.headshot) duel.headshot = true;
      if (weapon.startsWith("knife") || weapon === "bayonet") duel.style = "knife";
      else if (grenadeWeapons.has(weapon)) duel.style = "grenade";
      else if (event.thrusmoke || event.penetrated > 0) {
        // A surface flag alone also fires on glancing hits during a spray.
        if (event.headshot && event.dmg_health >= 100 && (event.thrusmoke || event.penetrated >= 2))
          tapRounds.get(round)?.candidates.push({
            duel,
            tick: parser.currentTick,
            weapon,
            style: event.thrusmoke ? "through-smoke" : "wallbang",
          });
      } else if (event.noscope) duel.style = "no-scope";
      else if (event.headshot && event.dmg_health >= 100 && tapWeapons.has(weapon)) {
        tapRounds.get(round)?.candidates.push({ duel, tick: parser.currentTick, weapon, style: "one-tap" });
      }
    },
    complete() {
      for (const tap of tapRounds.values()) {
        for (const { duel, tick, weapon, style } of tap.candidates) {
          if (isSingleShot(tap.shots.get(duel.attacker.id) ?? [], tick, weapon)) duel.style = style;
        }
      }
      for (const [number, setups] of flashRounds) {
        for (const setup of setups)
          if (setup.moments.length >= 2)
            rounds.get(number)?.tactical?.push({
              player: setup.player,
              kind: "flash-setup",
              from: setup.from,
              moments: setup.moments,
              affected: setup.moments.length,
            });
      }
    },
  };
}
