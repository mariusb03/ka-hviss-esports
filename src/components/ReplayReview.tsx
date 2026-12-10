import { useEffect, useRef, useState } from "react";
import { type Review, type WorkerUpdate } from "../replay/review";
import "./ReplayReview.css";
import RoundReview from "./RoundReview";
import { publishedReview } from "../replay/published";

function LocalReplay() {
  const worker = useRef<Worker | null>(null);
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

  return (
    <section id="replays" className="replay-review" aria-labelledby="replay-title">
      <h2 id="replay-title">Import a demo</h2>
      <p>Open a CS2 demo for round-by-round playback. The file stays on your device.</p>
      <div className="replay-import" onDragOver={event => event.preventDefault()}
        onDrop={event => { event.preventDefault(); load(event.dataTransfer.files[0]); }}>
        <label className="replay-file">Choose .dem file
          <input type="file" accept=".dem" onChange={event => {
            load(event.target.files?.[0]);
            event.target.value = "";
          }} />
        </label>
        <span>{fileName || "or drop an extracted replay here"}</span>
        {percent !== null && <button type="button" onClick={() => { stop(); setFileName(""); }}>Cancel</button>}
      </div>
      <div role="status">
        {percent !== null && <p>Reading replay… {percent}%</p>}
        {error && <p className="replay-error">{error}</p>}
      </div>
      {review && <RoundReview review={review} />}
    </section>
  );
}

function selectedReport() {
  return /^#review-([a-f0-9-]{36})$/i.exec(location.hash)?.[1] ?? null;
}

function TeamReplay({ id }: { id: string }) {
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
    <a href="#matches">← Recent team matches</a>
    <h2 ref={heading} tabIndex={-1}>Team replay review</h2>
    {review ? <RoundReview review={review} reportId={id} /> : <p role="status">{error
      ? "Couldn’t load this review. Refresh the page to retry."
      : publishedReview(id) ? "Loading round review…" : "This match hasn’t synced yet."}</p>}
    <p><a href="#replays">Open a local demo</a></p>
  </section>;
}

export default function ReplayReview() {
  const [id, setId] = useState(selectedReport);
  useEffect(() => {
    const update = () => setId(selectedReport());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return id ? <TeamReplay key={id} id={id} /> : <LocalReplay />;
}
