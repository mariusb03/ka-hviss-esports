import { mapLabel } from "../data/match-format";
import { bestPlayerHighlights } from "../replay/highlight-quality";
import { highlightLibrary } from "../replay/videos";
import { highlightClipKey, highlightTitle } from "../replay/video-format";

export default function PlayerHighlights({ player }: { player: string }) {
  const clips = bestPlayerHighlights(highlightLibrary, player);
  return (
    <section className="player-report-section" aria-labelledby="player-highlights-title">
      <h2 id="player-highlights-title">Best highlights</h2>
      {clips.length ? (
        <ol className="player-highlight-grid">
          {clips.map((clip) => (
            <li key={clip.src}>
              <a href={`#highlights/${clip.matchId}/${highlightClipKey(clip)}`}>
                {clip.posterSrc && <img src={clip.posterSrc} alt="" loading="lazy" width="320" height="180" />}
                <strong>{highlightTitle(clip)}</strong>
                <span>
                  {mapLabel(clip.map)} · Round {clip.round}
                </span>
              </a>
            </li>
          ))}
        </ol>
      ) : (
        <p>No first-person highlights have been published for this player.</p>
      )}
    </section>
  );
}
