import { useLayoutEffect, useRef, useState } from "react";
import type { Order } from "./roster-order";

export function useRosterOrder() {
  const [order, setOrder] = useState<Order>("number");
  const list = useRef<HTMLUListElement>(null);
  const origins = useRef(new Map<Element, DOMRect>());
  function sort(next: Order) {
    if (next === order) return;
    origins.current.clear();
    if (
      list.current &&
      document.documentElement.dataset.reduce !== "true" &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      for (const card of list.current.children) origins.current.set(card, card.getBoundingClientRect());
    }
    setOrder(next);
  }
  useLayoutEffect(() => {
    const moves = [...origins.current].map(([card, from]) => {
      const to = card.getBoundingClientRect();
      return { card, x: from.left - to.left, y: from.top - to.top };
    });
    origins.current.clear();
    const animations = moves
      .filter(({ x, y }) => x || y)
      .map(({ card, x, y }) =>
        card.animate([{ transform: `translate(${x}px,${y}px) scale(.96)` }, { transform: "none" }], {
          duration: 360,
          easing: "cubic-bezier(.18,.8,.24,1)",
        }),
      );
    return () => animations.forEach((animation) => animation.cancel());
  }, [order]);
  return { order, sort, list };
}
