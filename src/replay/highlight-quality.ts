import { isReverseClip, type HighlightKind, type ReplayVideo } from "./video-format.ts";

const rarity: Partial<Record<HighlightKind, number>> = {
  ace: 10,
  clutch: 6,
  "ninja-defuse": 10,
  "flash-setup": 9,
  "one-tap": 6,
  "no-scope": 7,
  "through-smoke": 4,
  wallbang: 4,
  knife: 6,
  grenade: 4,
};

// Editorial points, not a probability. Missing demo evidence uses a conservative fallback.
export function playBreakdown(clip: ReplayVideo) {
  if (isReverseClip(clip)) return;
  const c = clip.context;
  const ninja = clip.kind === "ninja-defuse";
  const setup = clip.kind === "flash-setup";
  const pressure = Math.max(0, (c?.opponents ?? 0) - (c?.teammates ?? 0));
  const swing = ninja
    ? 30
    : c?.swing != null
      ? Math.min(30, c.swing * 0.6)
      : clip.clutch
        ? 24
        : setup
          ? 20
          : Math.min(22, clip.kills * 4);
  const pace = c?.paceMs != null && clip.kills >= 2 ? Math.max(0, 6 - c.paceMs / 1200) : 0;
  const technique = Math.min(
    20,
    clip.kills * 3 +
      pace +
      (c?.headshots ?? 0) * 3 +
      (clip.singleShot ? 9 : 0) +
      (clip.kind === "no-scope" ? 6 : 0),
  );
  const difficulty = Math.min(
    20,
    Math.max(pressure * 4, (clip.clutch ?? 0) * 5) + (c?.underbuy ? 6 : 0) + (c?.late ? 4 : 0) + (ninja ? 10 : 0),
  );
  const tactics = Math.min(
    15,
    ninja || setup
      ? 10 + (clip.affected ?? 0) * 2
      : (c?.trades ?? 0) * 4 + (c?.opening ? 2 : 0) + (c?.afterPlant ? 3 : 0) + (clip.clutch ? 5 : 0),
  );
  const uncommon = clip.kind ? (rarity[clip.kind as HighlightKind] ?? 0) : 0;
  return { swing, technique, difficulty, tactics, uncommon, personal: clip.personalBonus ?? 0 };
}

export function highlightMerit(clip: ReplayVideo) {
  const parts = playBreakdown(clip);
  return parts ? Object.values(parts).reduce((sum, value) => sum + value, 0) : 0;
}

// The library arrives newest first. Score a whole match before adding it to history.
export function personalize<T extends ReplayVideo & { player: string; finishedAt: string }>(clips: T[]) {
  const history = new Map<string, number[]>();
  const chronological = [...clips].reverse();
  for (let i = 0; i < chronological.length; ) {
    const start = i;
    while (i < chronological.length && chronological[i].finishedAt === chronological[start].finishedAt) i++;
    const batch = chronological
      .slice(start, i)
      .filter((c) => !isReverseClip(c))
      .map((clip) => ({
        clip,
        key: clip.player.toLowerCase(),
        merit: highlightMerit({ ...clip, personalBonus: 0 }),
      }));
    for (const { clip, key, merit } of batch) {
      const prior = history.get(key) ?? [];
      if (prior.length >= 5)
        clip.personalBonus = Math.round((5 * prior.filter((v) => v < merit).length) / prior.length);
    }
    for (const { key, merit } of batch) {
      const prior = history.get(key) ?? [];
      prior.push(merit);
      history.set(key, prior);
    }
  }
  return clips;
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
