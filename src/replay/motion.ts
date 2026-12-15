import type { Motion, Position } from "./review.ts";

export function nukeFloor(at: Position): "upper" | "lower" {
  return at[2] < -495 ? "lower" : "upper";
}

export function positionsAt(motion: Motion, ms: number) {
  const { frames, deaths } = motion;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (frames[mid][0] <= ms) lo = mid;
    else hi = mid - 1;
  }
  const [time, ...players] = frames[lo];
  const [nextTime, ...next] = frames[lo + 1] ?? frames[lo];
  const ratio = nextTime > time ? Math.max(0, Math.min(1, (ms - time) / (nextTime - time))) : 0;
  return players.flatMap(([id, x, y, z]) => {
    if (deaths.some((death) => death.victim === id && death.seconds * 1000 <= ms)) return [];
    const following = next.find(([index]) => index === id);
    if (!following) return [{ id, at: [x, y, z] as Position }];
    return [
      {
        id,
        at: [
          x + (following[1] - x) * ratio,
          y + (following[2] - y) * ratio,
          z + (following[3] - z) * ratio,
        ] as Position,
      },
    ];
  });
}

export function facingAt(motion: Motion, ms: number, id: number) {
  if (!motion.facing) return;
  const index = motion.frames.findLastIndex((f) => f[0] <= ms);
  const frame = motion.frames[index];
  if (!frame) return;
  for (let i = 1; i < frame.length; i++) {
    const entry = frame[i];
    if (Array.isArray(entry) && entry[0] === id) return motion.facing[index]?.[i - 1] ?? undefined;
  }
}
