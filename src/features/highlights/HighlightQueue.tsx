import { runtimes } from "virtual:nupix-clip-scores";
import { useState, useEffect } from "react";
import { clipProgress } from "./clip-progress";
import ClipPreview from "../../components/ClipPreview";
import ShareHighlight from "../../components/ShareHighlight";
import { mapLabel } from "../../data/match-format";
import type { PublishedHighlight } from "../../replay/videos";
import { clipName, matchDate } from "./clip-display";

function Progress({ src }: { src: string }) {
  const [reading, set] = useState(() => clipProgress(src));
  useEffect(() => {
    function update(e: Event) {
      if (e instanceof CustomEvent && (!e.detail || e.detail === src)) set(clipProgress(src));
    }
    window.addEventListener("nupix:progress", update);
    return () => window.removeEventListener("nupix:progress", update);
  }, [src]);
  const seconds = reading ? Math.ceil(reading.duration) : runtimes[src];
  if (!seconds) return null;
  return (
    <small className="clip-progress">
      {reading &&
        (reading.complete
          ? "Watched · "
          : Math.min(99, Math.floor((100 * reading.position) / reading.duration)) + "% · ")}
      {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
    </small>
  );
}
export default function HighlightQueue({
  clips,
  active,
  title,
  autoplay,
  onAutoplayChange,
  select,
}: {
  clips: PublishedHighlight[];
  active: PublishedHighlight;
  title: string;
  autoplay: boolean;
  onAutoplayChange: (value: boolean) => void;
  select: (clip: PublishedHighlight) => void;
}) {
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
      <ol>
        {clips.map((clip) => (
          <li key={clip.src}>
            <button
              className="highlight-queue__clip"
              type="button"
              aria-pressed={active.src === clip.src}
              onClick={() => select(clip)}
            >
              <span>
                <ClipPreview clip={clip} />
                <strong>{clipName(clip)}</strong>
                <span>
                  {clip.map && `${mapLabel(clip.map)} · `}Round {clip.round}
                </span>
              </span>
              <Progress src={clip.src} />
              {clip.finishedAt && (
                <time dateTime={clip.finishedAt}>{matchDate.format(new Date(clip.finishedAt))}</time>
              )}
            </button>
            <ShareHighlight clip={clip} />
          </li>
        ))}
      </ol>
    </section>
  );
}
