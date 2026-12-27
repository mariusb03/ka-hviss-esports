import { clipProgress } from "./clip-progress";
import { useEffect, useState } from "react";
import { favoriteKey, useFavorites } from "../../components/useFavorites";
import { savedClipSource, highlightLibrary, replayVideos, type PublishedHighlight } from "../../replay/videos";
import { highlightKinds, reverseKinds } from "../../replay/video-format";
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
  const [filters, setFilters] = useState(() => saved?.filters ?? initialHighlightFilters(options));
  useEffect(() => {
    const clear = () =>
      setFilters((current) => (current.excludeSeen ? { ...current, excludeSeen: undefined } : current));
    window.addEventListener("nupix:history-cleared", clear);
    return () => window.removeEventListener("nupix:history-cleared", clear);
  }, []);
  const [mix, setMix] = useState<PublishedHighlight[] | undefined>(saved?.mix);
  const { favorites, toggle, temporary } = useFavorites();
  const isFavorite = (clip: PublishedHighlight) => favorites.has(favoriteKey(clip));
  const base = playlist ?? mix ?? (matchId ? replayVideos(matchId) : highlightLibrary);
  const savedSource =
    playlist ?? mix ?? (matchId ? savedClipSource.filter((c) => c.matchId === matchId) : savedClipSource);
  const results = browseHighlights(base, filters, mix ? undefined : sharedClip, isFavorite, savedSource);
  const { mode, onlyFavorites, player, map, match, kind, round } = filters;
  const hasFilters = Boolean(
    filters.order === "per-match" ||
    filters.excludeSeen ||
    onlyFavorites ||
    player ||
    map ||
    match ||
    kind ||
    round,
  );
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
    toggleUnseen: () =>
      update({
        excludeSeen: filters.excludeSeen
          ? undefined
          : results.library.filter((c) => clipProgress(c.src)).map((c) => c.src),
      }),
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
