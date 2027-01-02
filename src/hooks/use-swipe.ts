import { useRef, type TouchEvent } from "react";
// Keep screen edges for OS navigation and leave vertical scrolling alone.
export function useSwipe(step: (offset: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart(event: TouchEvent) {
      const point = event.touches[0];
      start.current =
        event.touches.length === 1 && point.clientX > 28 && point.clientX < innerWidth - 28
          ? { x: point.clientX, y: point.clientY }
          : null;
    },
    onTouchCancel() {
      start.current = null;
    },
    onTouchEnd(event: TouchEvent) {
      const from = start.current;
      start.current = null;
      const point = event.changedTouches[0];
      if (!from || !point || event.touches.length) return;
      const dx = point.clientX - from.x;
      if (Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(point.clientY - from.y) * 1.8) step(dx < 0 ? 1 : -1);
    },
  };
}
