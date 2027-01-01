import { useEffect, useRef, useState } from "react";
import { scoreLabel } from "../../replay/verified-scores";
import ClipPreview from "../../components/ClipPreview";
import ShareHighlight from "../../components/ShareHighlight";
import { mapLabel } from "../../data/match-format";
import type { PublishedHighlight } from "../../replay/videos";
import { clipName, matchDate } from "./clip-display";

export default function HighlightQueue({
  initialCount,
  clips,
  active,
  title,
  autoplay,
  onAutoplayChange,
  select,
}: {
  initialCount?: number;
  clips: PublishedHighlight[];
  active: PublishedHighlight;
  title: string;
  autoplay: boolean;
  onAutoplayChange: (value: boolean) => void;
  select: (clip: PublishedHighlight) => void;
}) {
  const queue = useRef<HTMLOListElement>(null);
  // Keep transport and random selections in view without scrolling the page.
  const position = clips.findIndex((c) => c.src === active.src);
  const batch = 60;
  const [limit, expand] = useState(Math.max(initialCount ?? 0, batch));
  const count = Math.max(limit, Math.ceil((position + 1) / batch) * batch);
  useEffect(() => {
    const list = queue.current;
    const current = list?.children[position];
    if (!list || !current) return;
    const bounds = list.getBoundingClientRect(),
      item = current.getBoundingClientRect();
    if (item.top < bounds.top) list.scrollTop += item.top - bounds.top;
    else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
  }, [position, active.src]);
  return (
    <section className="highlight-queue" aria-labelledby="highlight-queue-title">
      <header>
        <label className="auto-next">
          <input type="checkbox" checked={autoplay} onChange={(e) => onAutoplayChange(e.target.checked)} />{" "}
          Autoplay
        </label>
        <h2 id="highlight-queue-title">{title}</h2>
        <span role="status">
          {clips.length} {clips.length === 1 ? "clip" : "clips"}
        </span>
      </header>
      {clips.length > 1 && position >= 0 && (
        <div className="queue-jump">
          <label>
            Jump to clip
            <select
              aria-label="Jump to clip"
              value={active.src}
              onChange={(e) => {
                const clip = clips.find((c) => c.src === e.target.value);
                if (clip) select(clip);
              }}
            >
              {clips.map((clip, i) => (
                <option key={clip.src} value={clip.src}>
                  {i + 1} · {clipName(clip)} · {mapLabel(clip.map ?? "")} R{clip.round}
                </option>
              ))}
            </select>
          </label>
          <i aria-hidden="true" style={{ width: (100 * (position + 1)) / clips.length + "%" }} />
        </div>
      )}
      <ol ref={queue}>
        {clips.slice(0, count).map((clip, index) => (
          <li key={clip.src}>
            <button
              className="highlight-queue__clip"
              type="button"
              aria-pressed={active.src === clip.src}
              onClick={() => select(clip)}
            >
              <span>
                <ClipPreview clip={clip} />
                <b className="queue-index" aria-hidden="true">
                  {active.src === clip.src ? <i /> : String(index + 1).padStart(2, "0")}
                </b>
                <strong>{clipName(clip)}</strong>
                <span>
                  {clip.map && `${mapLabel(clip.map)} · `}Round {clip.round}
                  {clip.score && <em className="queue-score"> · {scoreLabel(clip.score)}</em>}
                </span>
              </span>
              {clip.finishedAt && (
                <time dateTime={clip.finishedAt}>{matchDate.format(new Date(clip.finishedAt))}</time>
              )}
            </button>
            <ShareHighlight compact clip={clip} />
          </li>
        ))}
        {clips.length > count && (
          <li>
            <button
              className="surface-button"
              type="button"
              onClick={() => {
                expand(count + batch);
                requestAnimationFrame(() =>
                  queue.current?.children[count]?.querySelector("button")?.focus({ preventScroll: true }),
                );
              }}
            >
              Show more clips · {clips.length - count} left
            </button>
          </li>
        )}
      </ol>
    </section>
  );
}
