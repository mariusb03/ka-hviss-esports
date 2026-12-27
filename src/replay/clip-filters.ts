import type { PublishedHighlight } from "./videos.ts";
import { clipMatchesKind, isReverseClip, type ClipKind } from "./video-format.ts";
import { compareHighlightQuality } from "./highlight-quality.ts";

type ClipFilters = {
  mode: "all" | "highlights" | "reverse";
  order: "latest" | "best" | "per-match";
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
  const playerOptions = [
    ...new Set(byScope.filter((clip) => !kind || clipMatchesKind(clip, kind)).map((clip) => clip.player)),
  ].sort((a, b) => a.localeCompare(b));
  if (player && !playerOptions.includes(player)) playerOptions.unshift(player);
  const byPlayer = byScope.filter((clip) => !player || clip.player === player);
  let clips = byPlayer.filter((clip) => !kind || clipMatchesKind(clip, kind));
  if (order === "best") clips.sort(compareHighlightQuality);
  if (order === "per-match" && mode === "highlights") {
    const winners = new Map<string, PublishedHighlight>();
    for (const candidate of clips) {
      const current = winners.get(candidate.matchId);
      if (!current || compareHighlightQuality(candidate, current) < 0) winners.set(candidate.matchId, candidate);
    }
    clips = [...winners.values()];
  }
  const active = clips.find((clip) => clip.src === selected) ?? clips[0];
  const activeIndex = active ? clips.indexOf(active) : -1;

  return {
    modeClips,
    matchOptions,
    mapOptions,
    roundOptions,
    playerOptions,
    byPlayer,
    clips,
    active,
    activeIndex,
  };
}
