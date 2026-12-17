import { nukeFloor, positionsAt } from "./motion.ts";
import type { Motion, Position, UtilityKind } from "./review.ts";
export const utilityStyles: Record<UtilityKind, { label: string; mark: string; radius: number; hold: number }> = {
  he: { label: "HE grenade", mark: "HE", radius: 30, hold: 950 },
  flash: { label: "Flash", mark: "✦", radius: 33, hold: 800 },
  smoke: { label: "Smoke", mark: "S", radius: 29, hold: 20_000 },
  fire: { label: "Fire", mark: "F", radius: 33, hold: 7_000 },
  decoy: { label: "Decoy", mark: "D", radius: 24, hold: 15_000 },
};

export type Floor = "upper" | "lower";

export type MapBounds = { posX: number; posY: number; scale: number };

export function gridBounds(motion: Motion): MapBounds {
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity,
    top = -Infinity;
  for (const [, ...positions] of motion.frames)
    for (const [, x, y] of positions) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
  if (!Number.isFinite(left)) return { posX: -1, posY: 1, scale: 1 };
  const size = Math.max(right - left, top - bottom, 1) * 1.14;
  return { posX: (left + right - size) / 2, posY: (bottom + top + size) / 2, scale: size / 1024 };
}

export function lowerRadar(motion: Motion, bounds: MapBounds) {
  let left = 330,
    top = 240,
    right = 900,
    bottom = 830;
  function fit([x, y, z]: Position) {
    if (nukeFloor([x, y, z]) !== "lower") return;
    const u = (x - bounds.posX) / bounds.scale;
    const v = (bounds.posY - y) / bounds.scale;
    left = Math.min(left, u - 42);
    top = Math.min(top, v - 42);
    right = Math.max(right, u + 42);
    bottom = Math.max(bottom, v + 42);
  }
  for (const [, ...positions] of motion.frames) for (const [, x, y, z] of positions) fit([x, y, z]);
  for (const effect of motion.utility ?? []) fit(effect.at);
  for (const flight of motion.projectiles ?? []) for (const [, x, y, z] of flight.points) fit([x, y, z]);
  if (motion.bomb) fit(motion.bomb.at);
  return `${left} ${top} ${right - left} ${bottom - top}`;
}

export function roundEvents(motion: Motion) {
  const kills = motion.deaths.map((death) => {
    const victim = motion.players[death.victim];
    const attacker = death.attacker === undefined ? undefined : motion.players[death.attacker];
    const label =
      attacker && death.attacker !== death.victim ? `${attacker.name} → ${victim.name}` : `${victim.name} died`;
    return {
      ms: Math.ceil(death.seconds * 1000),
      label,
      at: death.at,
      kind: "kills",
      detail: death.weapon || "World",
    };
  });
  const utility = (motion.utility ?? []).map((effect) => ({
    ms: effect.ms,
    label: utilityStyles[effect.kind].label,
    at: effect.at,
    kind: "utility",
    detail: "Utility",
  }));
  const bomb = motion.bomb;
  const objective = bomb
    ? [
        {
          ms: bomb.ms,
          label: `Bomb planted${bomb.site ? " at " + bomb.site : ""}`,
          at: bomb.at,
          kind: "objective",
          detail: "Objective",
        },
        ...(bomb.result
          ? [
              {
                ms: bomb.result.ms,
                label: `Bomb ${bomb.result.kind}`,
                at: bomb.at,
                kind: "objective",
                detail: "Objective",
              },
            ]
          : []),
      ]
    : [];
  const previous = new Map<number, number>();
  const damage = (motion.health ?? []).flatMap(([ms, id, hp]) => {
    if (
      !motion.players[id] ||
      !Number.isInteger(hp) ||
      hp < 1 ||
      hp > 100 ||
      ms < 0 ||
      ms > (motion.frames.at(-1)?.[0] ?? -1)
    )
      return [];
    const last = previous.get(id);
    previous.set(id, hp);
    if (last === undefined || last <= hp) return [];
    const at = positionsAt(motion, ms).find((player) => player.id === id)?.at;
    return [
      {
        ms,
        at,
        label: motion.players[id].name + " −" + (last - hp) + " HP",
        kind: "damage",
        detail: "Sampled HP · " + last + " → " + hp,
      },
    ];
  });
  return [...kills, ...utility, ...objective, ...damage].sort((a, b) => a.ms - b.ms);
}

export function roundDuration(motion: Motion) {
  return Math.max(
    motion.frames.at(-1)?.[0] ?? 0,
    motion.bomb?.result?.ms ?? motion.bomb?.ms ?? 0,
    ...motion.deaths.map((death) => Math.ceil(death.seconds * 1000)),
    ...(motion.utility ?? []).map((effect) => effect.ms),
  );
}

export function frameAt(motion: Motion, ms: number, follow: number | null, showTrails: boolean) {
  const casualties = motion.deaths.filter((death) => death.seconds * 1000 <= ms);
  const visible = positionsAt(motion, ms);
  const alive = new Set(visible.map((player) => player.id));
  const trails = new Map<number, Position[]>();
  if (showTrails) {
    for (let ago = 1200; ago > 0; ago -= 240) {
      if (ms < ago) continue;
      for (const player of positionsAt(motion, ms - ago)) {
        if (!alive.has(player.id) || (follow !== null && follow !== player.id)) continue;
        const track = trails.get(player.id) ?? [];
        track.push(player.at);
        trails.set(player.id, track);
      }
    }
  }
  const utility =
    motion.utility?.filter(
      (effect) => effect.ms <= ms && ms < (effect.end ?? effect.ms + utilityStyles[effect.kind].hold),
    ) ?? [];
  const bomb = motion.bomb && motion.bomb.ms <= ms ? motion.bomb : undefined;
  const result = bomb?.result && bomb.result.ms <= ms ? bomb.result.kind : undefined;
  const followedPosition =
    visible.find((player) => player.id === follow)?.at ??
    casualties.findLast((death) => death.victim === follow)?.at;

  return { casualties, visible, alive, trails, utility, bomb, result, followedPosition };
}

export type PlaybackFrame = ReturnType<typeof frameAt>;
