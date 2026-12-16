import { useCallback, useLayoutEffect, useRef, useState, type HTMLAttributes } from "react";
import "./ScrollRow.css";

type Props = HTMLAttributes<HTMLElement> & {
  as?: "nav" | "div" | "section";
  subject: string;
};

export default function ScrollRow({ as: Tag = "div", subject, ...props }: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState(0);

  const measure = useCallback(() => {
    const box = frame.current!;
    const row = box.firstElementChild as HTMLElement;

    const max = row.scrollWidth - row.clientWidth;
    // Compare with the full width so the controls can disappear after resizing.
    const available = box.clientWidth - row.offsetWidth;
    const overflow = max > available + 1 && row.clientWidth > 0;
    setEdges(overflow ? (row.scrollLeft > 1 ? 1 : 0) | (row.scrollLeft < max - 1 ? 2 : 0) : 0);
  }, []);
  useLayoutEffect(measure, [measure, props.children]);
  useLayoutEffect(() => {
    const box = frame.current!;
    const row = box.firstElementChild as HTMLElement;
    const resize = new ResizeObserver(measure);
    resize.observe(box);
    resize.observe(row);
    if (row.firstElementChild) resize.observe(row.firstElementChild);
    row.addEventListener("scroll", measure);
    return () => {
      resize.disconnect();
      row.removeEventListener("scroll", measure);
    };
  }, [measure]);

  function arrow(left: boolean) {
    return (
      <button
        type="button"
        className="scroll-arrow"
        data-side={left ? "left" : "right"}
        aria-label={`Scroll ${subject} ${left ? "left" : "right"}`}
        disabled={!(edges & (left ? 1 : 2))}
        onClick={(event) => {
          event.stopPropagation();
          const row = frame.current!.firstElementChild!;
          const reduced =
            document.documentElement.dataset.reduce === "true" ||
            matchMedia("(prefers-reduced-motion: reduce)").matches;
          row.scrollBy({
            left: (left ? -1 : 1) * row.clientWidth * 0.8,
            behavior: reduced ? "instant" : "smooth",
          });
        }}
      >
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="m7 4 6 6-6 6"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    );
  }
  return (
    <div className="scroll-frame" ref={frame} data-overflow={!!edges}>
      <Tag {...props} />
      {!!edges && (
        <>
          {arrow(true)}
          {arrow(false)}
        </>
      )}
    </div>
  );
}
