import { ShareNetworkIcon } from "@phosphor-icons/react";
import { useId, useRef, useState } from "react";
import "./ShareHighlight.css";

export default function ShareLink({
  href,
  label,
  subject,
  compact,
  clipStyle,
}: {
  href: string;
  label: string;
  subject: string;
  compact?: boolean;
  clipStyle?: boolean;
}) {
  const [copiedHref, setCopiedHref] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const url = new URL(href, `${location.origin}${location.pathname}`).href;
  const copied = url === copiedHref;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedHref(url);
    } catch {
      setCopiedHref("");
      dialog.current?.showModal();
      field.current?.select();
    }
  }

  return (
    <div className={clipStyle ? "clip-share" : "review-share"}>
      <button
        className={clipStyle ? "clip-share__button" : "surface-button"}
        type="button"
        aria-label={`${subject}${copied ? ", link copied" : ""}`}
        onClick={copyLink}
      >
        {copied ? "Copied" : compact ? <ShareNetworkIcon size={19} aria-hidden /> : label}
      </button>
      <span className="sr-only" role="status">
        {copied ? "Link copied." : ""}
      </span>
      <dialog className="clip-share-dialog" ref={dialog} aria-labelledby={titleId}>
        <h2 id={titleId}>{subject}</h2>
        <label>
          Copy this link
          <input ref={field} value={url} readOnly onFocus={(event) => event.currentTarget.select()} />
        </label>
        <form method="dialog">
          <button type="submit" className="surface-button">
            Done
          </button>
        </form>
      </dialog>
    </div>
  );
}
