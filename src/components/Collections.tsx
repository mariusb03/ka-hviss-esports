import { useState } from "react";
import { mapLabel } from "../data/match-format";
import {
  clipRefKey,
  decodeLibraryItem,
  encodeLibraryItem,
  titleLimit,
  type ClipCollection,
} from "../data/team-library";
import { removeLibraryItem, saveLibraryItem, saveSharedItem, useTeamLibrary } from "../data/use-team-library";
import { sharedHighlight, type PublishedHighlight } from "../replay/videos";
import { highlightTitle } from "../replay/video-format";
import Highlights from "../features/highlights";
import ShareLink from "./ShareLink";
import "./TeamReview.css";

function CollectionDetails({ collection, shared }: { collection: ClipCollection; shared: boolean }) {
  const [message, setMessage] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [rename, setRename] = useState(false);
  const playlist = collection.clips.map((ref) => sharedHighlight(ref.matchId, ref.key));
  const clips = playlist.filter((clip): clip is PublishedHighlight => Boolean(clip));
  function update(next: ClipCollection) {
    if (saveLibraryItem(next)) {
      setMessage("Collection saved.");
      return true;
    }
    setMessage("This browser couldn’t save the collection.");
    return false;
  }
  function move(from: number, offset: number) {
    const ordered = [...collection.clips];
    const [clip] = ordered.splice(from, 1);
    ordered.splice(from + offset, 0, clip);
    update({ ...collection, clips: ordered });
  }
  return (
    <section className="review-library__details" aria-labelledby="collection-title">
      <div className="review-library-card">
        <div>
          <h2 id="collection-title">{collection.title}</h2>
          <p>
            {clips.every((c) => c.sourceSegments?.length) &&
              clips.length > 0 &&
              "Approx. " +
                Math.round(
                  clips.flatMap((c) => c.sourceSegments ?? []).reduce((n, v) => n + v.endMs - v.startMs, 0) / 1000,
                ) +
                "s · "}
            {clips.length} playable {clips.length === 1 ? "clip" : "clips"}
            {shared ? " · Shared collection" : ""}
          </p>
        </div>
        <div className="review-actions">
          <ShareLink
            href={`#collections?share=${encodeLibraryItem(collection)}`}
            label="Share collection"
            subject="Share highlight collection"
          />
          {shared ? (
            <button
              className="surface-button"
              type="button"
              onClick={() => {
                const saved = saveSharedItem(collection);
                if (saved) location.hash = `collections?id=${saved}`;
                else setMessage("This browser couldn’t save the collection.");
              }}
            >
              Save shared collection
            </button>
          ) : (
            <>
              <button
                className="surface-button"
                type="button"
                aria-expanded={rename}
                onClick={() => setRename((value) => !value)}
              >
                Rename
              </button>
              <button
                className="surface-button"
                type="button"
                aria-expanded={confirmRemove}
                onClick={() => setConfirmRemove((value) => !value)}
              >
                Remove collection
              </button>
            </>
          )}
        </div>
        {rename && (
          <form
            className="review-form review-form--inline"
            onSubmit={(event) => {
              event.preventDefault();
              const title = String(new FormData(event.currentTarget).get("title") ?? "").trim();
              if (!title) {
                setMessage("Give the collection a name.");
                return;
              }
              if (update({ ...collection, title })) setRename(false);
            }}
          >
            <label>
              Collection name
              <input name="title" defaultValue={collection.title} maxLength={titleLimit} required />
            </label>
            <button className="surface-button" type="submit">
              Save name
            </button>
          </form>
        )}
        {confirmRemove && (
          <div className="review-actions">
            <button
              className="surface-button"
              type="button"
              onClick={() => {
                if (removeLibraryItem(collection.id)) location.hash = "collections";
                else setMessage("This browser couldn’t remove the collection.");
              }}
            >
              Confirm removal
            </button>
            <button className="surface-button" type="button" onClick={() => setConfirmRemove(false)}>
              Cancel
            </button>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </div>
      {clips.length > 0 ? (
        <Highlights playlist={clips} embedded />
      ) : (
        <p className="review-library-card">This collection has no playable clips yet.</p>
      )}
      {clips.length < collection.clips.length && (
        <p className="nupix-muted">Some clips in this collection are currently unavailable.</p>
      )}
      {!shared && collection.clips.length > 0 && (
        <details className="review-library-card">
          <summary>Manage clip order</summary>
          <ol className="review-sort-list">
            {collection.clips.map((ref, index) => {
              const clip = playlist[index];
              const label = clip
                ? `${clip.player} · ${highlightTitle(clip)} · ${clip.map ? `${mapLabel(clip.map)} · ` : ""}Round ${clip.round}`
                : `Unavailable clip ${index + 1}`;
              return (
                <li key={clipRefKey(ref)}>
                  <span>{label}</span>
                  <div className="review-actions">
                    <button
                      className="surface-button"
                      type="button"
                      disabled={index === 0}
                      aria-label={`Move up ${label}`}
                      onClick={() => move(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      className="surface-button"
                      type="button"
                      disabled={index === collection.clips.length - 1}
                      aria-label={`Move down ${label}`}
                      onClick={() => move(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      className="surface-button"
                      type="button"
                      aria-label={`Remove ${label}`}
                      onClick={() =>
                        update({
                          ...collection,
                          clips: collection.clips.filter((_, item) => item !== index),
                        })
                      }
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </details>
      )}
    </section>
  );
}

export default function Collections({ id, share }: { id: string | null; share: string | null }) {
  const saved = useTeamLibrary().filter((item) => item.kind === "collection");
  const shared = decodeLibraryItem(share);
  const selected = shared?.kind === "collection" ? shared : (saved.find((item) => item.id === id) ?? saved[0]);
  return (
    <section className="review-library" aria-labelledby="collections-title">
      <a className="back-link" href="#highlights">
        ← Highlights
      </a>
      <header className="review-library__heading">
        <h1 id="collections-title">Highlight collections</h1>
        <p>Keep clips together and send a link to the playlist. Saved collections stay in this browser.</p>
      </header>
      {share && shared?.kind !== "collection" && (
        <p role="alert">This shared collection link is incomplete or invalid.</p>
      )}
      {saved.length > 0 && (
        <nav className="view-tabs" aria-label="Saved collections">
          {saved.map((item) => (
            <a
              key={item.id}
              href={`#collections?id=${item.id}`}
              aria-current={selected?.id === item.id && !share ? "page" : undefined}
            >
              {item.title}
            </a>
          ))}
        </nav>
      )}
      {selected ? (
        <CollectionDetails
          key={`${selected.id}-${share !== null}`}
          collection={selected}
          shared={shared?.kind === "collection"}
        />
      ) : (
        <p className="review-library-card">
          Choose Save to collection while watching any highlight to start a playlist.
          <div className="pills">
            <a href="#highlights">Browse clips →</a>
            <a href="#favorites">Favorites →</a>
          </div>
        </p>
      )}
    </section>
  );
}
