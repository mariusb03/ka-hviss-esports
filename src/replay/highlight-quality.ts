import { isReverseClip, type HighlightKind, type ReplayVideo } from "./video-format.ts";

const merit: Partial<Record<HighlightKind, number>> = {
  ace: 55,
  clutch: 43,
  "ninja-defuse": 67,
  "flash-setup": 49,
  "one-tap": 26,
  "no-scope": 29,
  "through-smoke": 27,
  wallbang: 26,
  knife: 25,
  grenade: 27,
};

export function highlightMerit(clip: ReplayVideo) {
  if (isReverseClip(clip)) return 0;
  const kind = clip.kind as HighlightKind | undefined;
  const { opponents = 0, teammates = 0, paceMs, trades = 0 } = clip.context ?? {};
  const pressure = teammates > 0 ? Math.max(0, opponents - teammates) * 5 : 0;
  const pace = paceMs !== undefined && clip.kills >= 2 ? Math.max(0, 9 - paceMs / 1500) : 0;
  const clutch = clip.clutch ? 10 + clip.clutch * 8 : 0;
  const impact = kind === "ninja-defuse" || kind === "flash-setup" ? Math.min(4, clip.affected ?? 0) * 5 : 0;
  return (
    ((kind && merit[kind]) || 12) + Math.min(5, clip.kills) * 4 + pressure + pace + clutch + impact + trades * 3
  );
}

export function compareHighlightQuality(a: ReplayVideo, b: ReplayVideo) {
  return highlightMerit(b) - highlightMerit(a);
}

export function bestPlayerHighlights<T extends ReplayVideo & { player: string; matchId: string }>(
  clips: readonly T[],
  player: string,
) {
  const selected: T[] = [];
  const name = player.toLowerCase();
  const candidates = clips
    .filter((clip) => clip.player.toLowerCase() === name && !isReverseClip(clip))
    .sort(compareHighlightQuality);
  for (const clip of candidates) {
    if (
      selected.some(
        (other) =>
          other.matchId === clip.matchId &&
          other.round === clip.round &&
          Math.abs(other.momentMs - clip.momentMs) <= 5000,
      )
    )
      continue;
    selected.push(clip);
    if (selected.length === 5) break;
  }
  return selected;
}
