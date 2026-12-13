import type { Combatant } from "./review.ts";
import type { WhiffStats } from "./video-format.ts";

type Position = { x: number; y: number; z: number };
type Shot = { seconds: number; position?: Position | null; yaw?: number };
type Spray = { weapon: string; shots: Shot[]; interrupted?: boolean };
type Impact = { seconds: number; weapon: string; victim: Combatant; healthDamage: number };

const magazine: Readonly<Record<string, number>> = {
  ak47: 30,
  m4a1: 30,
  m4a1_silencer: 20,
  galilar: 35,
  famas: 25,
  aug: 30,
  sg556: 30,
  mac10: 30,
  mp9: 30,
  mp7: 30,
  mp5sd: 30,
  ump45: 25,
  p90: 50,
  bizon: 64,
  m249: 100,
  negev: 150,
};
const shotGap = 0.28;
const afterSpray = 1.15;
const hitTolerance = 2 / 64;
const normalizeWeapon = (weapon: string) => weapon.replace(/^weapon_/, "");

function aimingNear(shot: Shot, target?: Position | null) {
  if (!shot.position || !target || shot.yaw === undefined || !Number.isFinite(shot.yaw)) return false;
  const { x, y, z } = shot.position;
  const dx = target.x - x;
  const dy = target.y - y;
  if (Math.hypot(dx, dy) > 1250 || Math.abs(z - target.z) > 140) return false;
  const yaw = (Math.atan2(dy, dx) * 180) / Math.PI;
  return Math.abs(((yaw - shot.yaw + 540) % 360) - 180) <= 35;
}

export function trackWhiffs() {
  const sprays = new Map<string, Spray>();
  const impacts = new Map<string, Impact[]>();
  return {
    reset() {
      sprays.clear();
      impacts.clear();
    },
    interrupt(id: string) {
      const spray = sprays.get(id);
      if (spray) spray.interrupted = true;
    },
    fire(id: string, rawWeapon: string, shot: Shot) {
      const weapon = normalizeWeapon(rawWeapon);
      if (!Object.hasOwn(magazine, weapon)) {
        sprays.delete(id);
        return;
      }
      const prior = sprays.get(id);
      const last = prior?.shots.at(-1);
      if (prior?.weapon === weapon && !prior.interrupted && last && shot.seconds - last.seconds <= shotGap) {
        prior.shots.push(shot);
      } else sprays.set(id, { weapon, shots: [shot] });
    },
    hurt(id: string, victim: Combatant, rawWeapon: string, seconds: number, healthDamage: number) {
      const weapon = normalizeWeapon(rawWeapon);
      if (!Object.hasOwn(magazine, weapon)) return;
      const registered = impacts.get(id) ?? [];
      registered.push({ weapon, victim, seconds, healthDamage });
      impacts.set(id, registered);
    },
    finish(
      victim: Combatant,
      killer: Combatant,
      seconds: number,
      killerPosition?: Position | null,
    ): { firstShot: number; stats: WhiffStats } | undefined {
      const spray = sprays.get(victim.id);
      sprays.delete(victim.id);
      const damage = impacts.get(victim.id) ?? [];
      impacts.delete(victim.id);
      if (!spray) return;
      const { shots, weapon } = spray;
      const first = shots[0].seconds;
      const last = shots[shots.length - 1].seconds;
      if (shots.length < Math.max(14, Math.ceil(magazine[weapon] * 0.6)) || seconds - last > afterSpray) return;
      const landed = new Set<number>();
      let totalDamage = 0;
      let hitKiller = false;
      for (const impact of damage) {
        if (
          impact.weapon !== weapon ||
          impact.seconds < first - hitTolerance ||
          impact.seconds > last + hitTolerance
        )
          continue;
        if (impact.victim.side === victim.side) return;
        let nearest = -1;
        let offset = hitTolerance + Number.EPSILON;
        for (const [index, shot] of shots.entries()) {
          const distance = Math.abs(shot.seconds - impact.seconds);
          if (distance >= offset) continue;
          nearest = index;
          offset = distance;
        }
        if (nearest < 0) continue;
        landed.add(nearest);
        totalDamage += impact.healthDamage;
        hitKiller ||= impact.victim.id === killer.id;
      }
      // The victim must have been firing at their eventual killer or landed a shot on them.
      if (!hitKiller && !shots.slice(-8).some((shot) => aimingNear(shot, killerPosition))) return;
      if (landed.size > 2 || totalDamage > 35) return;
      return { firstShot: first, stats: { shots: shots.length, hits: landed.size } };
    },
  };
}
