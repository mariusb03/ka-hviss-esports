import { useId, useRef, useState } from "react";
import { mapLabel } from "../data/match-format";
import {
  encodeLibraryItem,
  noteLimit,
  playKinds,
  playSites,
  replayPointLabel,
  titleLimit,
  type ReplayNote,
  type ReplayPoint,
  type SavedPlay,
} from "../data/team-library";
import { removeLibraryItem, saveLibraryItem, saveSharedItem } from "../data/use-team-library";
import { roundMomentLink } from "../replay/round-insights";
import ShareLink from "./ShareLink";
import "./TeamReview.css";

type Entry = ReplayNote | SavedPlay;
const label = (value: ReplayPoint) =>
  `${mapLabel(value.map)} · Round ${value.round} · ${replayPointLabel(value.ms)}`;

export function ReplayEntryEditor({
  kind,
  point,
  item,
  pause,
}: {
  kind: Entry["kind"];
  point: ReplayPoint;
  item?: Entry;
  pause?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const titleId = useId();
  const [message, setMessage] = useState("");
  const [captured, setCaptured] = useState(point);
  const play = item?.kind === "play" ? item : undefined;
  const heading = item
    ? kind === "play"
      ? "Edit play"
      : "Edit note"
    : kind === "play"
      ? "Save play"
      : "Add note";
  return (
    <div className="review-entry-editor">
      <button
        className="surface-button"
        type="button"
        onClick={() => {
          pause?.();
          setCaptured(point);
          setMessage("");
          form.current?.reset();
          dialog.current?.showModal();
        }}
      >
        {heading}
      </button>
      <dialog className="review-dialog" ref={dialog} aria-labelledby={titleId}>
        <h2 id={titleId}>{heading}</h2>
        <p className="nupix-muted">{label(captured)}</p>
        <form
          className="review-form"
          ref={form}
          onSubmit={(event) => {
            event.preventDefault();
            const input = new FormData(event.currentTarget);
            const text = String(input.get("text") ?? "").trim();
            const base = { id: item?.id ?? crypto.randomUUID(), text, point: captured };
            const title = String(input.get("title") ?? "").trim();
            const site = playSites.find((value) => value === input.get("site")) ?? "Other";
            const category = playKinds.find((value) => value === input.get("category")) ?? "Other";
            if (kind === "play" ? !title : !text) {
              setMessage(kind === "play" ? "Enter a name for the play." : "Enter a note.");
              return;
            }
            const saved = saveLibraryItem(
              kind === "play" ? { kind, ...base, title, site, category } : { kind, ...base },
            );
            if (!saved) {
              setMessage("This browser couldn’t save the entry.");
              return;
            }
            dialog.current?.close();
            setMessage(kind === "play" ? "Play saved to your playbook." : "Note saved at this timestamp.");
          }}
        >
          {kind === "play" && (
            <>
              <label>
                Play name
                <input
                  name="title"
                  defaultValue={play?.title}
                  maxLength={titleLimit}
                  placeholder="B retake through cave"
                  required
                />
              </label>
              <div className="review-form__row">
                <label>
                  Site or area
                  <select name="site" defaultValue={play?.site ?? "A"}>
                    {playSites.map((site) => (
                      <option key={site}>{site}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Type
                  <select name="category" defaultValue={play?.category ?? "Execute"}>
                    {playKinds.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}
          <label>
            {kind === "play" ? "What everyone does" : "Review note"}
            <textarea
              name="text"
              rows={4}
              defaultValue={item?.text}
              maxLength={noteLimit}
              required={kind === "note"}
              placeholder={
                kind === "note"
                  ? "What should the team look at here?"
                  : "Who throws which grenade, and where does everyone go?"
              }
            />
          </label>
          {message && <p role="alert">{message}</p>}
          <div className="review-actions">
            <button className="surface-button" type="submit">
              Save {kind}
            </button>
            <button
              className="surface-button"
              type="button"
              onClick={() => {
                setMessage("");
                dialog.current?.close();
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
      <span className="sr-only" role="status">
        {message}
      </span>
    </div>
  );
}

export function ReplayEntryCard({
  item,
  shared,
  jump,
}: {
  item: Entry;
  shared?: boolean;
  jump?: (ms: number) => void;
}) {
  const [message, setMessage] = useState("");
  const { point } = item;
  const replay = roundMomentLink(point.matchId, point.round, point.ms);
  const share =
    item.kind === "play"
      ? `#playbook?share=${encodeLibraryItem(item)}`
      : `${replay}&note=${encodeLibraryItem(item)}`;
  return (
    <article className="review-library-card">
      <div>
        <p className="review-moment__meta">
          {label(point)}
          {item.kind === "play" ? ` · ${item.site} · ${item.category}` : ""}
        </p>
        {item.kind === "play" && <h3>{item.title}</h3>}
        {item.text && <p className="review-entry-text">{item.text}</p>}
      </div>
      <div className="review-actions">
        {jump ? (
          <button className="surface-button" type="button" onClick={() => jump(point.ms)}>
            Jump to {replayPointLabel(point.ms)}
          </button>
        ) : (
          <a className="surface-button" href={replay}>
            Open replay
          </a>
        )}
        <ShareLink
          href={share}
          label={item.kind === "play" ? "Share play" : "Share note"}
          subject={item.kind === "play" ? "Share play" : "Share replay note"}
        />
        {shared ? (
          <button
            className="surface-button"
            type="button"
            onClick={() => {
              setMessage(
                saveSharedItem(item) ? "Saved in this browser." : "This browser couldn’t save the entry.",
              );
            }}
          >
            Save shared {item.kind}
          </button>
        ) : (
          <>
            <ReplayEntryEditor key={JSON.stringify(item)} kind={item.kind} point={point} item={item} />
            <button
              className="surface-button"
              type="button"
              onClick={() => {
                if (!removeLibraryItem(item.id)) setMessage("This browser couldn’t remove the entry.");
              }}
            >
              Remove {item.kind}
            </button>
          </>
        )}
      </div>
      {message && <p role="status">{message}</p>}
    </article>
  );
}
