import { useEffect, useRef, useState } from "react";
import { type Review, type WorkerUpdate } from "../replay/review";
import "./ReplayReview.css";
import RoundReview from "./RoundReview";
import { publishedReview } from "../replay/published";
import { ReplayExtraStats } from "./MoreMatchStats";

type DemoPicker = (options: {
  id: string; types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle[]>;

function LocalReplay() {
  const worker = useRef<Worker | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => worker.current?.terminate(), []);

  function stop() {
    worker.current?.terminate();
    worker.current = null;
    setPercent(null);
  }

  function load(file?: File) {
    if (!file) return;
    stop();
    setReview(null);
    setError("");
    setFileName(file.name);
    if (!/\.dem$/i.test(file.name) || !file.size) {
      setError("Choose a non-empty .dem file. Extract compressed replays first.");
      return;
    }
    try {
      const task = new Worker(new URL("../replay/worker.ts", import.meta.url), { type: "module" });
      worker.current = task;
      setPercent(0);
      task.onmessage = ({ data }: MessageEvent<WorkerUpdate>) => {
        if (worker.current !== task) return;
        if (data.type === "progress") { setPercent(data.percent); return; }
        stop();
        if (data.type === "complete") setReview(data.review);
        else setError(data.message);
      };
      task.onerror = () => {
        if (worker.current !== task) return;
        stop();
        setError("The replay reader stopped. Try selecting the file again.");
      };
      task.postMessage(file);
    } catch {
      stop();
      setError("This browser couldn’t start the replay reader.");
    }
  }

  async function chooseDemo() {
    const browser = window as Window & { showOpenFilePicker?: DemoPicker };
    if (browser.showOpenFilePicker) {
      try {
        const [handle] = await browser.showOpenFilePicker({
          id: "nupix-cs2-demos",
          types: [{ description: "CS2 demo", accept: { "application/octet-stream": [".dem"] } }],
        });
        if (handle) load(await handle.getFile());
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    input.current?.click();
  }

  return (
    <section id="import" className="replay-review" aria-labelledby="replay-title">
      <a className="back-link" href="#matches">← Matches</a>
      <h2 id="replay-title">Import a demo</h2>
      <p>Open a CS2 demo for round-by-round playback. The file stays on your device.</p>
      <div className="replay-import" onDragOver={event => event.preventDefault()}
        onDrop={event => { event.preventDefault(); load(event.dataTransfer.files[0]); }}>
        <button type="button" className="surface-button" onClick={chooseDemo}>Choose .dem file</button>
        <input ref={input} hidden type="file" accept=".dem" onChange={event => {
          load(event.target.files?.[0]);
          event.target.value = "";
        }} />
        <a className="surface-button" href="nupix-demo-folder://open">Open CS2 demo folder</a>
        <span>{fileName || "or drop an extracted replay here"}</span>
        {percent !== null && <button type="button" onClick={() => { stop(); setFileName(""); }}>Cancel</button>}
      </div>
      <div role="status">
        {percent !== null && <p>Reading replay… {percent}%</p>}
        {error && <p className="replay-error">{error}</p>}
      </div>
      {review && <><RoundReview review={review} /><ReplayExtraStats stats={review.matchStats} /></>}
    </section>
  );
}

function TeamReplay({ id, showHighlights }: { id: string; showHighlights?: boolean }) {
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    const load = publishedReview(id);
    if (load) load().then(data => { if (active) setReview(data); })
      .catch(() => { if (active) setError(true); });
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollIntoView({ block: "start" });
    return () => { active = false; };
  }, [id]);

  return <section className="replay-review" id={`review-${id}`}>
    <div className="detail-crumbs"><a href="#matches">← Matches</a><a href="#highlights">All highlights</a></div>
    <h2 ref={heading} tabIndex={-1}>{review ? review.map.replace(/^(de|cs)_/, "").replaceAll("_", " ") : "Team replay review"}</h2>
    {review ? <><RoundReview review={review} reportId={id} showHighlights={showHighlights} />
      <ReplayExtraStats stats={review.matchStats} /></> : <p role="status">{error
      ? "Couldn’t load this review. Refresh the page to retry."
      : publishedReview(id) ? "Loading round review…" : "This match hasn’t synced yet."}</p>}
  </section>;
}

export default function ReplayReview({ id, showHighlights }: { id?: string; showHighlights?: boolean }) {
  return id ? <TeamReplay key={id} id={id} showHighlights={showHighlights} /> : <LocalReplay />;
}
