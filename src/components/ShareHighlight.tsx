import { useId, useRef, useState } from "react";
import { highlightClipKey } from "../replay/video-format";
import type { PublishedHighlight } from "../replay/videos";
import "./ShareHighlight.css";

export default function ShareHighlight({ clip }: { clip: PublishedHighlight }) {
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const url = new URL(location.href);
  url.search = "";
  url.hash = `highlights/${clip.matchId}/${highlightClipKey(clip)}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url.href);
      setCopied(true);
    } catch {
      setCopied(false);
      dialog.current?.showModal();
      field.current?.select();
    }
  }

  return <div className="clip-share">
    <button className="clip-share__button" type="button"
      aria-label={`Share ${clip.player}’s round ${clip.round} highlight${copied ? ", link copied" : ""}`}
      onClick={copyLink}>{copied ? "Copied" : "Share"}</button>
    <span className="sr-only" role="status">{copied ? "Highlight link copied." : ""}</span>
    <dialog className="clip-share-dialog" ref={dialog} aria-labelledby={titleId}>
      <h2 id={titleId}>Share highlight</h2>
      <label>Copy this link
        <input ref={field} value={url.href} readOnly onFocus={event => event.currentTarget.select()} />
      </label>
      <form method="dialog"><button type="submit" className="surface-button">Done</button></form>
    </dialog>
  </div>;
}
