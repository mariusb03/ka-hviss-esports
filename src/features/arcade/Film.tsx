import { useEffect, useMemo, useRef, useState } from "react";
import { players } from "../../data/players";
import { recapChanges } from "../ranked";
import { createPortal } from "react-dom";
import { mapPhoto, portrait } from "../../data/stage";
import { mapLabel } from "../../data/match-format";
import type { ExtraStatLine } from "../../data/extra-match-stats";
import { useResource } from "../../data/use-resource";
import { loadTeamHistory } from "../../data/team-history";
import { recordBreakers, display } from "./results";
import { publishedReview } from "../../replay/published";
import { buildMatchReview, type ReviewRound } from "../../data/match-review";
import type { TeamMatch } from "../../data/team-match";
import { formatLeetifyRating } from "../../data/match-format";
import { newBadges, recapAwards, roundStory } from "./recap";
import { RecapCard } from "./RecapCard";
import "./film.css";
import "./recap.css";

type Match = {
  summary?: TeamMatch;
  rounds?: ReviewRound[];
  map?: string;
  score: string;
  result: string;
  rows: ExtraStatLine[];
  id: string;
};
function Film({ game, exit }: { game: Match; exit: () => void }) {
  const { data } = useResource(loadTeamHistory);
  const hold = useRef({ scene: 0, remaining: 4200 });
  const ref = useRef<HTMLDialogElement>(null);
  const [position, seek] = useState<number | "summary">(0);
  const [playing, play] = useState(
    () =>
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      document.documentElement.dataset.reduce !== "true",
  );
  const [animated, animate] = useState(playing);
  const { scenes, ranked } = useMemo(() => recapAwards(game.rows), [game.rows]);
  const { data: demo } = useResource(game.summary ? publishedReview(game.id) : undefined);
  const rounds = useMemo(
    () => game.rounds ?? (demo ? buildMatchReview(game.id, game.summary, demo).rounds : []),
    [demo, game],
  );
  const run = roundStory(rounds, game.score);
  const end = scenes.length + 1;
  const step = position === "summary" ? end : Math.min(position, end);
  const scene = scenes[step - 1];
  const last = step === end;
  const [now] = useState(() => Date.now());
  const changes = useMemo(
    () => (last && data?.live && !data.incomplete ? recapChanges(data.matches, game.id, now) : undefined),
    [last, data, game.id, now],
  );
  const standings = [
    ...ranked,
    ...players
      .filter(
        (p) =>
          changes?.has(p.steamId) &&
          game.rows.some((r) => r.steam64_id === p.steamId) &&
          !ranked.some((r) => r.player === p),
      )
      .map((player) => ({ player, value: undefined })),
  ];
  const records = last && data?.live && !data.incomplete ? recordBreakers(data.matches, game.id) : [];
  const unlocks = last && data?.live && !data.incomplete ? newBadges(data.matches, game.id) : [];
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
    const timer = setTimeout(() => seek(step + 1 === end ? "summary" : step + 1), frame.remaining);
    return () => {
      clearTimeout(timer);
      frame.remaining = Math.max(0, frame.remaining - (performance.now() - started));
    };
  }, [step, playing, last, end]);
  function go(i: number) {
    animate(false);
    hold.current = { scene: -1, remaining: 4200 };
    play(false);
    seek(i >= end ? "summary" : Math.max(0, i));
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
      <div
        className="film-frame"
        key={step}
        aria-live="polite"
        data-tone={step % 3}
        data-scene={last ? "summary" : scene ? "award" : "result"}
      >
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
        {!last && (scene || scenes[0]) && (
          <div className="film-cast">
            {(scene ?? scenes[0]).leaders.slice(0, 2).map((p) => (
              <img key={p.steamId} {...portrait(p)} alt="" />
            ))}
          </div>
        )}
        <div className="film-caption">
          <small>
            {scene
              ? (scene.leaders.length > 1 ? "Shared lead" : "Nupix") + " / " + scene.title
              : last
                ? "Final score / " + map
                : "Nupix / " + game.result}
          </small>
          <h2 data-tie={scene && scene.leaders.length > 1}>
            {scene ? scene.leaders.map((p) => p.name).join(" + ") : last ? game.result : map}
          </h2>
          <strong>{scene ? scene.stat : game.score}</strong>
          {!scene && !last && run && (
            <div className="recap-run">
              <b>{run.title}</b>
              <div
                role="img"
                aria-label={rounds
                  .map((r) => "Round " + r.number + (r.winner === "main" ? " won" : " lost"))
                  .join(", ")}
              >
                {rounds.map((r, i) => (
                  <i key={r.number} data-win={r.winner === "main"} style={{ animationDelay: i * 0.045 + "s" }}>
                    {r.winner === "main" ? "W" : "L"}
                  </i>
                ))}
              </div>
              <span>
                {run.finish} of the last {run.count} won{run.longest > 1 ? " · Best run of " + run.longest : ""}
              </span>
            </div>
          )}
          {scene && (
            <div className="film-ribbon">
              {scene.leaders.map((p) => (
                <b key={p.steamId}>
                  #{p.number} · {p.name}
                </b>
              ))}
            </div>
          )}
          {last && standings.length > 0 && (
            <section className="recap-ratings" aria-label="Roster ratings">
              {standings.map(({ player, value }) => (
                <a
                  key={player.steamId}
                  href={"#review-" + game.id + "/stats?player=" + player.steamId}
                  onClick={exit}
                >
                  <img {...portrait(player)} alt="" />
                  <b>
                    {player.name}
                    {changes?.has(player.steamId) && <em className="recap-rp">{changes.get(player.steamId)}</em>}
                  </b>
                  <span data-positive={value != null && value >= 0}>
                    {value == null ? "—" : formatLeetifyRating(value)}
                  </span>
                </a>
              ))}
            </section>
          )}
          {(records.length > 0 || unlocks.length > 0) && (
            <aside>
              {unlocks.map((u) => (
                <span className="badge-drop" key={u.title + u.player.steamId}>
                  ★ Unlocked · {u.title} · {u.player.name}
                </span>
              ))}
              {records.length > 0 && <b>Personal records · {records.length}</b>}
              {records.map((r) => (
                <span key={r.player.steamId + r.label}>
                  {r.player.name} · {r.label} {display(r.previous, r.value)} → {display(r.value, r.previous)}
                </span>
              ))}
            </aside>
          )}
          {last && (
            <div>
              <RecapCard id={game.id} map={map} score={game.score} result={game.result} awards={scenes} />
              <a href={"#review-" + game.id + "/highlights"} onClick={exit}>
                Highlights ↗
              </a>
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
              title={i === 0 ? "Result" : i === end ? "Summary" : scenes[i - 1].title}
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
