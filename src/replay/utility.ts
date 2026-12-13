import { DemoReader, EntityMode } from "cs2parser/browser";
import type { Motion, Position, Projectile, UtilityEffect, UtilityKind } from "./review.ts";

type UtilityReader = DemoReader<typeof EntityMode.GAMEPLAY>;
type WorldPoint = { x: number; y: number; z: number };
type GrenadeEvent = WorldPoint & { entityid: number };

const weapons = {
  hegrenade: ["he", "CHEGrenadeProjectile"],
  flashbang: ["flash", "CFlashbangProjectile"],
  smokegrenade: ["smoke", "CSmokeGrenadeProjectile"],
  incgrenade: ["fire", "CMolotovProjectile"],
  molotov: ["fire", "CMolotovProjectile"],
  decoy: ["decoy", "CDecoyProjectile"],
} as const;

function point({ x, y, z }: WorldPoint): Position | undefined {
  if ([x, y, z].every(Number.isFinite)) return [Math.round(x), Math.round(y), Math.round(z)];
}

function entityPosition(className: string, properties: Record<string, unknown>): Position | undefined {
  const prefix = `${className}.CBodyComponentBaseAnimGraph.m_skeletonInstance.m_vecOrigin.`;
  const coords = ["X", "Y", "Z"].map((axis) => {
    const cell = properties[prefix + "m_cell" + axis];
    const offset = properties[prefix + "m_vec" + axis];
    return typeof cell === "number" && typeof offset === "number" ? cell * 512 - 16384 + offset : NaN;
  });
  return point({ x: coords[0], y: coords[1], z: coords[2] });
}

export function captureUtility(parser: UtilityReader, live: () => { motion: Motion; ms: number } | undefined) {
  const effects = new Map<string, UtilityEffect>();
  const flights = new Map<number, { track: Projectile; className: (typeof weapons)[keyof typeof weapons][1] }>();
  const observedFlights = new Set<string>();

  function begin(kind: UtilityKind, event: GrenadeEvent) {
    const round = live();
    const at = point(event);
    if (!round || !at) return;
    const effect = { kind, at, ms: round.ms };
    (round.motion.utility ??= []).push(effect);
    effects.set(`${kind}:${event.entityid}`, effect);
  }

  function finish(kind: UtilityKind, event: { entityid: number }) {
    const round = live();
    const effect = effects.get(`${kind}:${event.entityid}`);
    if (round && effect) effect.end = round.ms;
  }

  parser.gameEvents.on("hegrenade_detonate", (event) => begin("he", event));
  parser.gameEvents.on("flashbang_detonate", (event) => begin("flash", event));
  parser.gameEvents.on("smokegrenade_detonate", (event) => begin("smoke", event));
  parser.gameEvents.on("smokegrenade_expired", (event) => finish("smoke", event));
  parser.gameEvents.on("inferno_startburn", (event) => begin("fire", event));
  parser.gameEvents.on("inferno_expire", (event) => finish("fire", event));
  parser.gameEvents.on("inferno_extinguish", (event) => finish("fire", event));
  parser.gameEvents.on("decoy_started", (event) => begin("decoy", event));
  parser.gameEvents.on("decoy_detonate", (event) => finish("decoy", event));
  parser.gameEvents.on("grenade_thrown", (event) => {
    const round = live();
    const name = event.weapon?.replace(/^weapon_/, "");
    if (!round || !name || !Object.hasOwn(weapons, name) || event.entityid === undefined) return;
    const weapon = weapons[name as keyof typeof weapons];
    if (event.projectileId && observedFlights.has(event.projectileId)) return;
    if (event.projectileId) observedFlights.add(event.projectileId);
    const [kind, className] = weapon;
    const track = { kind, points: [] };
    flights.set(event.entityid, { track, className });
    (round.motion.projectiles ??= []).push(track);
  });
  parser.gameEvents.on("grenade_flight_end", (event) => flights.delete(event.entityid));
  parser.gameEvents.on("grenade_deleted", (event) => flights.delete(event.entityid));
  parser.gameEvents.on("bomb_planted", (event) => {
    const round = live();
    if (!round) return;
    const bomb = parser
      .findEntities("CPlantedC4")
      .find((entity) => entity.properties["CPlantedC4.m_bBombTicking"]);
    const at =
      (bomb && entityPosition("CPlantedC4", bomb.properties)) ||
      (event.player?.position && point(event.player.position));
    if (!at) return;
    const site = bomb?.properties["CPlantedC4.m_nBombSite"];
    round.motion.bomb = { ms: round.ms, at, site: site === 0 ? "A" : site === 1 ? "B" : undefined };
  });
  function resolveBomb(kind: "defused" | "exploded") {
    const round = live();
    if (round?.motion.bomb) round.motion.bomb.result = { ms: round.ms, kind };
  }
  parser.gameEvents.on("bomb_defused", () => resolveBomb("defused"));
  parser.gameEvents.on("bomb_exploded", () => resolveBomb("exploded"));

  return {
    reset() {
      effects.clear();
      flights.clear();
      observedFlights.clear();
    },
    sample(ms: number) {
      for (const [id, { track, className }] of flights) {
        const properties = parser.getEntity(id, className);
        const at = properties && entityPosition(className, properties);
        if (at) track.points.push([ms, ...at]);
      }
    },
  };
}
