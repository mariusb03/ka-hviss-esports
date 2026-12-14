import { useState } from "react";
import { highlightLibrary, type PublishedHighlight } from "../replay/videos";
import { highlightTitle, highlightClipKey, isReverseClip } from "../replay/video-format";
import { formatMapName } from "../data/match-format";
import { favoriteKey, useFavorites } from "./useFavorites";
import ClipPreview from "./ClipPreview";
export function Tile({ clip }: { clip: PublishedHighlight }) {
  return (
    <>
      <ClipPreview clip={clip} />
      <span className="tile-info">
        <small>
          {formatMapName(clip.map)} · R{clip.round}
        </small>
        <strong>{clip.player}</strong>
        <span>{highlightTitle(clip)}</span>
      </span>
    </>
  );
}
export default function ClipGallery() {
  const { favorites, toggle, temporary } = useFavorites();
  const [filter, set] = useState("All");
  const saved = highlightLibrary.filter((c) => favorites.has(favoriteKey(c)));
  const clips = saved.filter((c) => filter === "All" || isReverseClip(c) === (filter === "Reverse"));
  return (
    <section className="vault">
      <a href="#highlights">← Highlights</a>
      <h1>Favorite clips</h1>
      <p>
        {saved.length} saved · {temporary ? "Session only" : "This browser"}
      </p>
      <div className="view-tabs">
        {["All", "Highlights", "Reverse"].map((f) => (
          <button key={f} aria-pressed={filter === f} onClick={() => set(f)}>
            {f}
          </button>
        ))}
      </div>
      {!clips.length && (
        <p className="quiet">
          {saved.length ? "No favorites in this category." : "Select the heart beneath a clip to keep it here."}{" "}
          <a href="#highlights">Browse clips →</a>
        </p>
      )}
      <div className="vault-grid">
        {clips.map((c) => (
          <article key={favoriteKey(c)}>
            <a className="film-tile" href={"#highlights/" + c.matchId + "/" + highlightClipKey(c)}>
              <Tile clip={c} />
            </a>
            <button
              className="surface-button"
              onClick={() => toggle(c)}
              aria-label={"Remove " + c.player + " round " + c.round + " from favorites"}
            >
              ♥ Remove
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
