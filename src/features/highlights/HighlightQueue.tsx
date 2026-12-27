import ClipPreview from "../../components/ClipPreview";
import ShareHighlight from "../../components/ShareHighlight";
import { mapLabel } from "../../data/match-format";
import type { PublishedHighlight } from "../../replay/videos";
import { clipName, matchDate } from "./clip-display";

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
              {clip.finishedAt && (
                <time dateTime={clip.finishedAt}>{matchDate.format(new Date(clip.finishedAt))}</time>
              )}
            </button>
            <ShareHighlight compact clip={clip} />
          </li>
        ))}
      </ol>
    </section>
  );
}
