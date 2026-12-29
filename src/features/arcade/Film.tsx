import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { mapPhoto, portrait } from "../../data/stage";
import { mapLabel } from "../../data/match-format";
import type { ExtraStatLine } from "../../data/extra-match-stats";
import { useResource } from "../../data/use-resource";
import { loadTeamHistory } from "../../data/team-history";
import { spotlight, recordBreakers, display } from "./results";
import "./film.css";

type Match = { map?: string; score: string; result: string; rows: ExtraStatLine[]; id: string };
function Film({ game, exit }: { game: Match; exit: () => void }) {
  const { data } = useResource(loadTeamHistory);
  const hold = useRef({ scene: 0, remaining: 4200 });
  const ref = useRef<HTMLDialogElement>(null);
  const [step, seek] = useState(0);
  const [playing, play] = useState(
    () =>
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      document.documentElement.dataset.reduce !== "true",
  );
  const [animated, animate] = useState(playing);
  const [scenes] = useState(() => {
    const titles = spotlight(game.rows);
    const picks = titles.slice(0, 2);
    const support = titles.find((t) => t.label === "Flash assists" || t.label === "Trade kills") ?? titles[2];
    if (support && !picks.includes(support)) picks.push(support);
    return picks;
  });
  const end = scenes.length + 1;
  const scene = scenes[step - 1];
  const last = step === end;
  const records = last && data?.live && !data.incomplete ? recordBreakers(data.matches, game.id) : [];
  const map = mapLabel(game.map || "Match");
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => play(false);
    motion.addEventListener("change", stop);
    document.addEventListener("visibilitychange", stop);
    return () => {
      dialog.close();
      motion.removeEventListener("change", stop);
      document.removeEventListener("visibilitychange", stop);
    };
  }, []);
  useEffect(() => {
    if (!playing || last) return;
    if (hold.current.scene !== step) hold.current = { scene: step, remaining: 4200 };
    const frame = hold.current;
    const started = performance.now();
    const timer = setTimeout(() => seek(step + 1), frame.remaining);
    return () => {
      clearTimeout(timer);
      frame.remaining = Math.max(0, frame.remaining - (performance.now() - started));
    };
  }, [step, playing, last]);
  function go(i: number) {
    animate(false);
    hold.current = { scene: -1, remaining: 4200 };
    play(false);
    seek(Math.max(0, Math.min(end, i)));
  }
  return createPortal(
    <dialog
      ref={ref}
      className="arc-film"
      aria-label="Match recap"
      onCancel={exit}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(step + 1);
        if (e.key === "ArrowLeft") go(step - 1);
      }}
      data-animated={animated && !last}
      data-playing={playing && !last}
    >
      <div className="film-frame" key={step} aria-live="polite" data-tone={step % 3}>
        <div className="film-map" style={{ backgroundImage: "url(" + mapPhoto(game.map) + ")" }} />
        <div className="film-slats" />
        {last && game.result === "Win" && (
          <div className="film-sparks" aria-hidden="true">
            {Array.from({ length: 32 }, (_, i) => (
              <i
                key={i}
                style={{
                  left: ((i * 37) % 100) + "%",
                  animationDelay: (i % 9) * 0.08 + "s",
                  background: ["#ffc56d", "#6df8d9", "#fff"][i % 3],
                }}
              />
            ))}
          </div>
        )}
        {scene && (
          <div className="film-cast">
            {scene.leaders.slice(0, 2).map((p) => (
              <img key={p.steamId} {...portrait(p)} alt="" />
            ))}
          </div>
        )}
        <div className="film-caption">
          <small>
            {scene
              ? (scene.leaders.length > 1 ? "Shared lead" : "Roster leader") + " / " + scene.label
              : last
                ? "Final score / " + map
                : "Nupix / Match recap"}
          </small>
          <h2 data-tie={scene && scene.leaders.length > 1}>
            {scene ? scene.leaders.map((p) => p.name).join(" + ") : last ? game.result : map}
          </h2>
          <strong>
            {scene
              ? display(scene.value, scene.label === "ADR" ? 100 : undefined) + " " + scene.label
              : game.score}
          </strong>
          {records.length > 0 && (
            <aside>
              <b>Personal records · {records.length}</b>
              {records.map((r) => (
                <span key={r.player.steamId + r.label}>
                  {r.player.name} · {r.label} {display(r.previous, r.value)} → {display(r.value, r.previous)}
                </span>
              ))}
            </aside>
          )}
          {last && (
            <div>
              <a href={"#review-" + game.id + "/stats"} onClick={exit}>
                Match details ↗
              </a>
              <a href="#hub?tab=arcade" onClick={exit}>
                Open Arcade ↗
              </a>
            </div>
          )}
        </div>
      </div>
      <header>
        <b>
          NUPIX / {String(step + 1).padStart(2, "0")} — {String(end + 1).padStart(2, "0")}
        </b>
        <button onClick={exit}>Close ×</button>
      </header>
      <footer>
        <div className="film-track">
          {Array.from({ length: end + 1 }, (_, i) => (
            <button
              key={i}
              aria-label={"Scene " + (i + 1)}
              aria-current={step === i ? "step" : undefined}
              onClick={() => go(i)}
            >
              <i data-seen={i <= step} />
            </button>
          ))}
        </div>
        <button disabled={!step} onClick={() => go(step - 1)}>
          Back
        </button>
        <button
          onClick={() => {
            if (last) {
              hold.current = { scene: 0, remaining: 4200 };
              seek(0);
            }
            animate(true);
            play(last || !playing);
          }}
        >
          {last ? "Replay" : playing ? "Pause" : "Play"}
        </button>
        <button disabled={last} onClick={() => go(step + 1)}>
          Next
        </button>
        <button disabled={last} onClick={() => go(end)}>
          Skip
        </button>
      </footer>
    </dialog>,
    document.body,
  );
}
export function RecapButton(game: Match) {
  const [open, set] = useState(false);
  return (
    <>
      <button className="arc-launch" onClick={() => set(true)}>
        ▶ Match recap
      </button>
      {open && <Film game={game} exit={() => set(false)} />}
    </>
  );
}
