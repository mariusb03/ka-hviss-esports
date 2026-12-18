import { filterClips } from "../../replay/clip-filters.ts";
import { clipMatchesKind, isReverseClip } from "../../replay/video-format.ts";
import type { PublishedHighlight } from "../../replay/videos.ts";

type Filters = Parameters<typeof filterClips>[1];
export type HighlightMode = Filters["mode"];
export type HighlightFilters = Filters & { onlyFavorites: boolean; excludeSeen?: string[] };

export function initialHighlightFilters({
  sharedClip,
  initialMatch,
  initialMode,
  initialRound,
  playlist,
}: {
  sharedClip?: PublishedHighlight | null;
  initialMatch: string;
  initialMode: HighlightMode;
  initialRound?: number;
  playlist?: PublishedHighlight[];
}): HighlightFilters {
  return {
    mode: playlist ? "all" : sharedClip && isReverseClip(sharedClip) ? "reverse" : initialMode,
    order: "latest",
    excludeSeen: undefined,
    match: initialMatch,
    map: "",
    round: initialRound,
    kind: "",
    player: "",
    selected: sharedClip?.src ?? "",
    onlyFavorites: false,
  };
}

export function clearHighlightFilters(filters: HighlightFilters): HighlightFilters {
  return {
    ...filters,
    order: filters.order === "per-match" ? "latest" : filters.order,
    excludeSeen: undefined,
    onlyFavorites: false,
    player: "",
    map: "",
    match: "",
    kind: "",
    round: undefined,
    selected: "",
  };
}

export function mixHighlightFilters(filters: HighlightFilters, firstClip: PublishedHighlight): HighlightFilters {
  return { ...clearHighlightFilters(filters), mode: "all", selected: firstClip.src };
}

export function changeHighlightScope(
  filters: HighlightFilters,
  available: PublishedHighlight[],
  map: string,
  match: string,
  round = filters.round,
): HighlightFilters {
  const selectedRound = match === filters.match && round ? round : undefined;
  const scoped = available.filter(
    (clip) =>
      (!map || clip.map === map) &&
      (!match || clip.matchId === match) &&
      (!selectedRound || clip.round === selectedRound),
  );
  const player = filters.player && scoped.some((clip) => clip.player === filters.player) ? filters.player : "";
  const { kind } = filters;
  const nextKind =
    kind && !scoped.some((clip) => (!player || clip.player === player) && clipMatchesKind(clip, kind)) ? "" : kind;
  return { ...filters, map, match, round: selectedRound, player, kind: nextKind };
}

export function changeHighlightMode(
  filters: HighlightFilters,
  mode: HighlightMode,
  library: PublishedHighlight[],
) {
  if (mode === filters.mode) return filters;
  const available = library.filter((clip) => mode === "all" || isReverseClip(clip) === (mode === "reverse"));
  const scoped = changeHighlightScope(filters, available, filters.map, filters.match);
  return {
    ...scoped,
    mode,
    order: mode === "reverse" || filters.order === "per-match" ? ("latest" as const) : filters.order,
  };
}

export function browseHighlights(
  base: PublishedHighlight[],
  filters: HighlightFilters,
  sharedClip: PublishedHighlight | null | undefined,
  isFavorite: (clip: PublishedHighlight) => boolean,
  savedSource: PublishedHighlight[] = base,
) {
  const fullLibrary =
    sharedClip && !base.some((clip) => clip.src === sharedClip.src) ? [sharedClip, ...base] : base;
  const savedClips = savedSource.filter(isFavorite);
  if (sharedClip && isFavorite(sharedClip) && !savedClips.some((c) => c.src === sharedClip.src))
    savedClips.unshift(sharedClip);
  const library = filters.onlyFavorites ? savedClips : fullLibrary;
  const hidden = new Set(filters.excludeSeen);
  const result = filterClips(
    library.filter((c) => !hidden.has(c.src)),
    filters,
  );
  return {
    ...result,
    library,
    savedClips,
    // An absent selection has no transport target in either direction.
    previous: result.clips[result.activeIndex - 1],
    next: result.clips[result.activeIndex + 1],
  };
}
