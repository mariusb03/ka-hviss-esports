import { Channel } from "./Channel";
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
  const [removed, undo] = useState<PublishedHighlight>(),
    [who, pick] = useState(""),
    [map, choose] = useState(""),
    [play, run] = useState(false);
  const saved = highlightLibrary.filter((c) => favorites.has(favoriteKey(c)));
  const clips = saved
    .filter((c) => (!who || c.player === who) && (!map || c.map === map))
    .filter((c) => filter === "All" || isReverseClip(c) === (filter === "Reverse"));
  return (
    <section className="vault">
      <a href="#highlights">← Highlights</a>
      <h1>Favorite clips</h1>
      <p>
        {saved.length} saved · {temporary ? "Session only" : "This browser"}
      </p>
      {saved.length > 0 && (
        <>
          <div className="view-tabs">
            {["All", "Highlights", "Reverse"].map((f) => (
              <button key={f} aria-pressed={filter === f} onClick={() => set(f)}>
                {f}
              </button>
            ))}
          </div>
          <div className="pills">
            <select aria-label="Favorite player" value={who} onChange={(e) => pick(e.target.value)}>
              <option value="">All players</option>
              {[...new Set(saved.map((c) => c.player).concat(who))].filter(Boolean).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <select aria-label="Favorite map" value={map} onChange={(e) => choose(e.target.value)}>
              <option value="">All maps</option>
              {[...new Set([...saved.map((c) => c.map), map])].map(
                (n) =>
                  n && (
                    <option value={n} key={n}>
                      {formatMapName(n)}
                    </option>
                  ),
              )}
            </select>
            <button disabled={!clips.length && !play} onClick={() => run(!play)}>
              {play ? "Close TV" : "Play all · " + clips.length}
            </button>
          </div>
        </>
      )}
      <div className="pills">
        {removed && (
          <button
            onClick={() => {
              toggle(removed);
              undo(undefined);
            }}
          >
            Undo removal · {removed.player}
          </button>
        )}
      </div>
      {play && !!clips.length && <Channel autoStart key={filter + who + map} clips={clips} />}
      {!clips.length && (
        <p className="quiet">
          {saved.length ? "No favorites match these filters." : "Select the heart beneath a clip to keep it here."}{" "}
          {saved.length > 0 && (
            <button
              className="surface-button"
              onClick={() => {
                set("All");
                pick("");
                choose("");
              }}
            >
              Reset filters
            </button>
          )}{" "}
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
              onClick={() => {
                toggle(c);
                undo(c);
              }}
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
