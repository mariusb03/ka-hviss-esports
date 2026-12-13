import type { KeyboardEvent } from "react";

export function replayKey(event: KeyboardEvent<HTMLElement>) {
  const target = event.target;
  if (
    event.defaultPrevented ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.shiftKey ||
    !(target instanceof Element) ||
    target.closest("input, select, textarea, [contenteditable]")
  )
    return;
  if (event.key === " " && target.closest("a, button, summary")) return;
  return event.key.toLowerCase();
}
