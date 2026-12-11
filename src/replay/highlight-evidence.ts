import type { DemoReader, EntityMode, Player } from "cs2parser/browser";
import type { Combatant, Duel } from "./review.ts";
import type { ReverseMoment } from "./match-events.ts";

export type RecordingRoundEvidence = {
  tick: number;
  endSeconds?: number;
  clutch?: { player: Combatant; opponents: number; from: number; to: number };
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
  const clutches = new Map<Combatant["side"], NonNullable<RecordingRoundEvidence["clutch"]>>();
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
  return {
    start(number: number) {
      for (const previous of rounds.keys()) if (previous >= number) rounds.delete(previous);
      rounds.set(number, { tick: parser.currentTick });
      alive.clear();
      clutches.clear();
      lastShot.clear();
      seeded = false;
      seed();
    },
    eliminate(victim: Combatant, seconds: number) {
      if (!seeded) return;
      alive.delete(victim.id);
      const sides = {
        CT: [...alive.values()].filter(player => player.side === "CT"),
        T: [...alive.values()].filter(player => player.side === "T"),
      };
      for (const side of ["CT", "T"] as const) {
        const opponents = sides[side === "CT" ? "T" : "CT"].length;
        if (sides[side].length === 1 && opponents >= 2 && !clutches.has(side)) {
          clutches.set(side, { player: sides[side][0], opponents, from: seconds, to: seconds });
        }
      }
    },
    finish(number: number, winner: number, seconds: number) {
      const round = rounds.get(number);
      if (!round) return;
      round.endSeconds = seconds;
      const clutch = winner === 2 ? clutches.get("T") : winner === 3 ? clutches.get("CT") : undefined;
      if (clutch && alive.has(clutch.player.id)) round.clutch = { ...clutch, to: seconds };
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
