import { useState } from "react";
import { clipRefKey, collectionLimit, titleLimit, type ClipCollection, type ClipRef } from "../data/team-library";
import { saveLibraryItem, useTeamLibrary } from "../data/use-team-library";
import "./TeamReview.css";

export default function SaveClip({ clip }: { clip: ClipRef }) {
  const collections = useTeamLibrary().filter((item) => item.kind === "collection");
  const [choice, setChoice] = useState("");
  const [result, setResult] = useState("");
  const [collectionId, setCollectionId] = useState("");
  const existing = collections.find((item) => item.id === choice);

  return (
    <details className="review-save-clip">
      <summary>Save to collection</summary>
      <form
        className="review-form"
        onSubmit={(event) => {
          event.preventDefault();
          setCollectionId("");
          const title = String(new FormData(event.currentTarget).get("title") ?? "").trim();
          if (!existing && !title) {
            setResult("Give the collection a name.");
            return;
          }
          const collection: ClipCollection = existing ?? {
            kind: "collection",
            id: crypto.randomUUID(),
            title,
            clips: [],
          };
          if (collection.clips.some((item) => clipRefKey(item) === clipRefKey(clip))) {
            setResult("This clip is already in the collection.");
            setCollectionId(collection.id);
            return;
          }
          if (collection.clips.length >= collectionLimit) {
            setResult(`This collection already has ${collectionLimit} clips.`);
            return;
          }
          if (!saveLibraryItem({ ...collection, clips: [...collection.clips, clip] })) {
            setResult("This browser couldn’t save the clip.");
            return;
          }
          event.currentTarget.reset();
          setChoice(collection.id);
          setCollectionId(collection.id);
          setResult(`Saved to ${collection.title}.`);
        }}
      >
        {collections.length > 0 && (
          <label>
            Collection
            <select
              value={existing?.id ?? ""}
              onChange={(event) => {
                setChoice(event.target.value);
                setResult("");
                setCollectionId("");
              }}
            >
              <option value="">New collection</option>
              {collections.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {!existing && (
          <label>
            New collection name
            <input name="title" maxLength={titleLimit} required />
          </label>
        )}
        <button className="surface-button" type="submit">
          Save clip
        </button>
        {result && <p role="status">{result}</p>}
        {collectionId && <a href={`#collections?id=${collectionId}`}>Open collection</a>}
      </form>
    </details>
  );
}
