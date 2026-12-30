import { useState } from "react";
import { favoriteKey, useFavorites } from "../../components/useFavorites";
import { savedClipSource, highlightLibrary, replayVideos, type PublishedHighlight } from "../../replay/videos";
import { highlightKinds, reverseKinds, isReverseClip } from "../../replay/video-format";
import {
  browseHighlights,
  changeHighlightMode,
  changeHighlightScope,
  clearHighlightFilters,
  initialHighlightFilters,
  mixHighlightFilters,
  type HighlightFilters,
  type HighlightMode,
} from "./highlight-browsing";

export type ClipSelection = { filters: HighlightFilters; mix?: PublishedHighlight[] };

type Options = Parameters<typeof initialHighlightFilters>[0] & { matchId?: string };

export function useHighlightBrowser(options: Options, saved?: ClipSelection) {
  const { playlist, sharedClip, matchId } = options;
  const [filters, setFilters] = useState(() => {
    if (saved) return saved.filters;
    const initial = initialHighlightFilters(options);
    if (matchId && initial.mode === "highlights" && !initial.round) {
      const clips = replayVideos(matchId);
      if (clips.length && clips.every(isReverseClip)) initial.mode = "all";
      else initial.order = "best";
    }
    return initial;
  });
  const [mix, setMix] = useState<PublishedHighlight[] | undefined>(saved?.mix);
  const { favorites, toggle, temporary } = useFavorites();
  const isFavorite = (clip: PublishedHighlight) => favorites.has(favoriteKey(clip));
  const base =
    playlist ??
    mix ??
    (matchId
      ? replayVideos(matchId).sort((a, b) => a.round - b.round || a.momentMs - b.momentMs)
      : highlightLibrary);
  const savedSource =
    playlist ?? mix ?? (matchId ? savedClipSource.filter((c) => c.matchId === matchId) : savedClipSource);
  const results = browseHighlights(base, filters, mix ? undefined : sharedClip, isFavorite, savedSource);
  const { mode, onlyFavorites, player, map, match, kind, round } = filters;
  const hasFilters = Boolean(onlyFavorites || player || map || match || kind || round);
  const kinds =
    mode === "reverse"
      ? reverseKinds
      : mode === "highlights"
        ? highlightKinds
        : { ...highlightKinds, ...reverseKinds };

  function update(patch: Partial<HighlightFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }
  function changeScope(nextMap: string, nextMatch: string, nextRound = round) {
    setFilters((current) => changeHighlightScope(current, results.modeClips, nextMap, nextMatch, nextRound));
  }
  function changeMap(next: string) {
    const keepMatch =
      match && (!next || results.library.some((clip) => clip.matchId === match && clip.map === next));
    changeScope(next, keepMatch ? match : "");
  }

  return {
    selection: { filters, mix },
    ...results,
    ...filters,
    kinds,
    base,
    mix,
    hasFilters,
    isFavorite,
    toggle,
    temporary,
    update,
    changeScope,
    changeMap,
    clearFilters: () => setFilters(clearHighlightFilters),
    changeMode: (next: HighlightMode) =>
      setFilters((current) => ({
        ...changeHighlightMode(current, next, results.library),
        onlyFavorites: false,
      })),
    toggleFavorites: () =>
      setFilters((current) => ({
        ...clearHighlightFilters(current),
        mode: "all",
        onlyFavorites: !current.onlyFavorites,
      })),
    select: (src: string) => update({ selected: src }),
    startMix: (list: PublishedHighlight[]) => {
      setFilters((current) => mixHighlightFilters(current, list[0]));
      setMix(list);
    },
    exitMix: () => {
      setMix(undefined);
      setFilters(clearHighlightFilters);
    },
  };
}
