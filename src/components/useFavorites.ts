import { useState } from "react";
import { highlightClipKey } from "../replay/video-format";
import type { PublishedHighlight } from "../replay/videos";
const key = "nupix:favorite-clips";
export function favoriteKey(clip: PublishedHighlight) {
  return clip.matchId + "/" + highlightClipKey(clip);
}
export function useFavorites() {
  const [favorites, set] = useState<Set<string>>(() => {
    try {
      const keys = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(keys)) return new Set(keys.filter((k) => typeof k === "string"));
    } catch {
      /* use memory */
    }
    return new Set();
  });
  const [temporary, warn] = useState(false);
  function toggle(clip: PublishedHighlight) {
    const next = new Set(favorites),
      id = favoriteKey(clip);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify([...next]));
      warn(false);
    } catch {
      warn(true);
    }
  }
  return { favorites, toggle, temporary };
}
