import { useRef, useEffect, useState } from "react";
import { renderClips } from "../replay/studio";
import type { PublishedHighlight } from "../replay/videos";
import { highlightTitle, isReverseClip } from "../replay/video-format";
import { formatMapName } from "../data/match-format";

function caption(c: PublishedHighlight) {
  return [formatMapName(c.map ?? ""), "R" + c.round, highlightTitle(c)].join(" · ");
}

export default function Recap({
  slides,
  clips,
}: {
  slides: { label: string; value: string }[];
  clips: PublishedHighlight[];
}) {
  const [omit, change] = useState<string[]>([]);
  const [order, reorder] = useState<string[]>([]);
  const selected = order.flatMap((src) => clips.find((c) => c.src === src) ?? []);
  const chosen = slides.filter((s) => !omit.includes(s.label));
  const task = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false),
    [status, set] = useState("");
  useEffect(() => () => task.current?.abort(), []);
  function move(index: number, by: number) {
    const list = selected.map((c) => c.src);
    const [item] = list.splice(index, 1);
    list.splice(index + by, 0, item);
    reorder(list);
  }
  async function download() {
    if (task.current) {
      task.current.abort();
      return;
    }
    const controller = new AbortController();
    task.current = controller;
    setBusy(true);
    set("Rendering locally · keep this tab visible");
    try {
      await renderClips(
        selected.map((c) => c.src),
        false,
        controller.signal,
        set,
        { slides: chosen, labels: selected.map(caption) },
      );
      set("Download started");
    } catch (e) {
      set(controller.signal.aborted ? "Export cancelled" : String(e));
    } finally {
      task.current = null;
      setBusy(false);
    }
  }
  return (
    <div className="movie-builder">
      <fieldset disabled={busy}>
        <details className="recap-options">
          <summary>
            Export slides · {chosen.length}/{slides.length}
          </summary>
          <button onClick={() => change(chosen.length ? slides.map((s) => s.label) : [])}>
            {chosen.length ? "Clear slides" : "Include all slides"}
          </button>
          {slides.map((s) => (
            <label key={s.label}>
              <input
                type="checkbox"
                checked={!omit.includes(s.label)}
                onChange={() =>
                  change(omit.includes(s.label) ? omit.filter((v) => v !== s.label) : [...omit, s.label])
                }
              />
              {s.label}
            </label>
          ))}
        </details>
        {clips.length > 0 && (
          <details className="recap-options">
            <summary>
              Add highlights · {selected.length}/{clips.length}
            </summary>
            <p>Clips play after the slides. Clear slides for a highlights-only reel.</p>
            {clips.some((c) => !isReverseClip(c)) && (
              <button
                onClick={() =>
                  reorder(
                    clips
                      .filter((c) => !isReverseClip(c))
                      .slice(0, 3)
                      .map((c) => c.src),
                  )
                }
              >
                Use top plays (up to 3)
              </button>
            )}
            {selected.length > 0 && <button onClick={() => reorder([])}>Clear clips</button>}
            <div className="movie-list">
              {[...selected, ...clips.filter((c) => !order.includes(c.src))].map((c, i) => {
                const checked = i < selected.length;
                return (
                  <div key={c.src}>
                    <label>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => reorder(checked ? order.filter((v) => v !== c.src) : [...order, c.src])}
                      />
                      <span>
                        {checked && i + 1 + ". "}
                        {caption(c)}
                        <small>{c.finishedAt?.slice(0, 10)}</small>
                      </span>
                    </label>
                    {checked && (
                      <>
                        <button
                          disabled={!i}
                          aria-label={"Move clip " + (i + 1) + " earlier"}
                          onClick={() => move(i, -1)}
                        >
                          ↑
                        </button>
                        <button
                          disabled={i === selected.length - 1}
                          aria-label={"Move clip " + (i + 1) + " later"}
                          onClick={() => move(i, 1)}
                        >
                          ↓
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </details>
        )}
      </fieldset>
      <button disabled={!chosen.length && !selected.length && !busy} onClick={download}>
        {busy ? "Cancel recap export" : "↓ Recap video"}
      </button>
      <span role="status">{status}</span>
    </div>
  );
}
