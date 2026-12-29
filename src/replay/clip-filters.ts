import type { PublishedHighlight } from "./videos.ts";
import { clipMatchesKind, isReverseClip, type ClipKind } from "./video-format.ts";
import { compareHighlightQuality } from "./highlight-quality.ts";

type ClipFilters = {
  mode: "all" | "highlights" | "reverse";
  order: "latest" | "best";
  match: string;
  map: string;
  round?: number;
  kind: ClipKind | "";
  player: string;
  selected: string;
};

export function filterClips(
  library: PublishedHighlight[],
  { mode, order, match, map, round, kind, player, selected }: ClipFilters,
) {
  const modeClips = library.filter((clip) => mode === "all" || isReverseClip(clip) === (mode === "reverse"));
  const matchOptions = [
    ...new Map(modeClips.filter((clip) => !map || clip.map === map).map((clip) => [clip.matchId, clip])).values(),
  ];
  const mapOptions = [...new Set(modeClips.flatMap((clip) => (clip.map ? [clip.map] : [])))].sort();
  if (map && !mapOptions.includes(map)) mapOptions.unshift(map);
  const byMatch = modeClips.filter((clip) => (!map || clip.map === map) && (!match || clip.matchId === match));
  const roundOptions = [...new Set(byMatch.map((clip) => clip.round).concat(round ? [round] : []))].sort(
    (a, b) => a - b,
  );
  const byScope = byMatch.filter((clip) => !round || clip.round === round);
  const playerCounts = new Map<string, number>();
  for (const clip of byScope) {
    if (!kind || clipMatchesKind(clip, kind))
      playerCounts.set(clip.player, (playerCounts.get(clip.player) ?? 0) + 1);
  }
  const playerOptions = [...playerCounts.keys()].sort((a, b) => a.localeCompare(b));
  if (player && !playerOptions.includes(player)) playerOptions.unshift(player);
  const byPlayer = byScope.filter((clip) => !player || clip.player === player);
  const clips = byPlayer.filter((clip) => !kind || clipMatchesKind(clip, kind));
  if (order === "best") clips.sort(compareHighlightQuality);
  const active = clips.find((clip) => clip.src === selected) ?? clips[0];
  const activeIndex = active ? clips.indexOf(active) : -1;

  return {
    modeClips,
    matchOptions,
    mapOptions,
    roundOptions,
    playerOptions,
    playerCounts,
    byPlayer,
    clips,
    active,
    activeIndex,
  };
}
