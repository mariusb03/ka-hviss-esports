import type { Route } from "../routes";

export type MatchPosition = { id: string; offset: number; top: number };

function cardFor(id: string) {
  return Array.from(document.querySelectorAll<HTMLElement>("#match-list [data-match-id]")).find(
    (card) => card.dataset.matchId === id,
  );
}

// Measure layout rather than the temporary transform used by the card entrance.
function layoutTop(card: HTMLElement) {
  let top = 0;
  for (let node: HTMLElement | null = card; node; node = node.offsetParent as HTMLElement | null)
    top += node.offsetTop;
  return top;
}

// Capture before React replaces the list. Keep the same anchor across review tabs.
export function nextPosition(previous: MatchPosition | undefined, route: Route) {
  if (route.page === "matches") return previous;
  const id = route.page === "review" ? route.props.id : route.page === "highlights" ? route.match : undefined;
  if (!id) return;
  const card = cardFor(id);
  if (card) return { id, offset: layoutTop(card) - window.scrollY, top: window.scrollY };
  return previous?.id === id ? previous : undefined;
}

export function restorePosition(position: MatchPosition) {
  const card = cardFor(position.id);
  // The feed may have changed or filters may occupy a different amount of space.
  function align() {
    const top = card ? layoutTop(card) - position.offset : position.top;
    if (Math.abs(window.scrollY - top) > 0.5) window.scrollTo({ top, behavior: "instant" });
  }
  align();
  if (!card) return;
  card.querySelector<HTMLElement>('a[href^="#review-"]')?.focus({ preventScroll: true });
  // Odds and the featured round rail can finish after the first frame.
  // Stop correcting immediately on any new user interaction.
  const observer = new ResizeObserver(align);
  observer.observe(document.getElementById("match-list") ?? card);
  const controller = new AbortController();
  const timer = window.setTimeout(stop, 1200);
  function stop() {
    observer.disconnect();
    controller.abort();
    window.clearTimeout(timer);
  }
  for (const event of ["wheel", "touchstart", "keydown", "pointerdown"])
    window.addEventListener(event, stop, { signal: controller.signal, passive: true });
  return stop;
}
