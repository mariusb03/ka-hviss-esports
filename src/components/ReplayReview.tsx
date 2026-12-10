import { useEffect, useRef, useState } from "react";
import { tradeWindowSeconds, type Review, type WorkerUpdate } from "../replay/review";
import "./ReplayReview.css";

function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function ReplayReview() {
  const worker = useRef<Worker | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [selected, setSelected] = useState(0);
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
    setSelected(0);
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

  const round = review?.rounds[selected];
  return (
    <section id="replays" className="replay-review" aria-labelledby="replay-title">
      <h2 id="replay-title">Replay review</h2>
      <p>Open a CS2 demo to review each round’s opening duel and trades. The file stays on your device.</p>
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
      {review && round && <div className="replay-result">
        <header>
          <h3>{review.map.replace(/^(de|cs)_/, "")} <small>· {review.rounds.length} rounds</small></h3>
          <label>Round <select value={selected} onChange={e => setSelected(Number(e.target.value))}>
            {review.rounds.map((item, index) => <option key={item.number} value={index}>{item.number}</option>)}
          </select></label>
        </header>
        <p>Time starts when freeze time ends. A trade means a teammate killed the opponent within {tradeWindowSeconds} seconds of the death.</p>
        {round.duels.length ? <ol className="replay-timeline">
          {round.duels.map((duel, index) => <li key={index}>
            <time>{clock(duel.seconds)}</time>
            <div>
              {index === 0 && <strong className="replay-opening">Opening duel</strong>}
              <div><b>{duel.attacker.name}</b> ({duel.attacker.side}) killed <b>{duel.victim.name}</b> ({duel.victim.side})</div>
              {duel.delay !== undefined && <span className="replay-trade">Traded {duel.tradedVictim}’s death after {duel.delay.toFixed(2)} s</span>}
            </div>
            <small>{duel.weapon}</small>
          </li>)}
        </ol> : <p>No opposing-player kills recorded in this round.</p>}
      </div>}
    </section>
  );
}
