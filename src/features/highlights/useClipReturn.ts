import { useEffect, useState, type MouseEvent } from "react";
import type { ClipSelection } from "./useHighlightBrowser";

type ReturnPoint = ClipSelection & { count: number; queue: number; page: number };

// Only store a key in browser history. Keep mix objects in memory and scope
// snapshots to individual visits, even when multiple entries share a URL.
const visits = new Map<string, ReturnPoint>();

export function useClipReturn(enabled: boolean) {
  const [saved] = useState(() => (enabled ? visits.get(history.state?.clipVisit) : undefined));

  useEffect(() => {
    if (!saved) return;
    const frame = requestAnimationFrame(() => {
      const list = document.querySelector(".highlight-queue ol");
      if (list) list.scrollTop = saved.queue;
      window.scrollTo({ top: saved.page, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [saved]);

  function remember(event: MouseEvent<HTMLElement>, selection: ClipSelection) {
    if (
      !enabled ||
      !(event.target instanceof Element) ||
      !event.target.closest('a[href^="#review-"]') ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const key = history.state?.clipVisit ?? crypto.randomUUID();
    history.replaceState({ ...history.state, clipVisit: key }, "");
    visits.delete(key);
    visits.set(key, {
      ...selection,
      count: event.currentTarget.querySelectorAll(".highlight-queue__clip").length,
      queue: event.currentTarget.querySelector(".highlight-queue ol")?.scrollTop ?? 0,
      page: window.scrollY,
    });
    if (visits.size > 32) visits.delete(visits.keys().next().value!);
  }
  return { saved, remember };
}
