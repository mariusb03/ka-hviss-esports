import Recap from "./Recap";
import { useState, useEffect, useRef } from "react";
import { players, type Player } from "../data/players";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import { row, mean, rate, progress, weekStart, won, ids } from "../data/hub";
import { premierSeasonForMatch, premierSeasons } from "../data/leaderboard-periods";
import { useResource } from "../data/use-resource";
import { loadRatings } from "../data/feeds";
import { formatMapName as mapLabel } from "../data/match-format";
import { portrait, mapPhoto } from "../data/stage";
import { highlightLibrary } from "../replay/videos";
import { compareHighlightQuality } from "../replay/highlight-quality";
import { isReverseClip, highlightClipKey, highlightTitle } from "../replay/video-format";
import PlayerHighlights from "./PlayerHighlights";
type Props = { games: Game[]; player: Player };
function best(games: Game[], id: string) {
  return games.filter((g) => row(g, id)?.dpr != null).sort((a, b) => row(b, id)!.dpr! - row(a, id)!.dpr!);
}
function review(g: Game) {
  return "#review-" + g.id;
}
function usePoints(player: Player) {
  return useResource(loadRatings).data?.find((p) => p.steamId === player.steamId)?.history ?? [];
}
function Unlock({ level, id }: { level: number; id: string }) {
  const [notice, show] = useState(false);
  useEffect(() => {
    try {
      const key = "nupix:level:" + id;
      const previous = Number(localStorage.getItem(key));
      if (previous >= level) return;
      localStorage.setItem(key, String(level));
      if (previous) {
        const timer = setTimeout(() => {
          show(true);
          document.dispatchEvent(new Event("nupix-unlock"));
        }, 10);
        return () => clearTimeout(timer);
      }
    } catch {
      /* storage optional */
    }
  }, [id, level]);
  return notice ? (
    <div role="status" className="hub-card">
      Level {level} unlocked! <button onClick={() => show(false)}>Dismiss</button>
    </div>
  ) : null;
}
export function Personal({ games, player }: Props) {
  const id = player.steamId;
  const [ceremony, reveal] = useState(-1);
  const [season, set] = useState(0);
  const pool = games.filter((g) => !season || premierSeasonForMatch(g) === season);
  const mine = pool.filter((g) => row(g, id));
  const stats = progress(pool, id),
    record = best(mine, id)[0];
  const [start] = useState(() => weekStart(new Date()));
  const week = games.filter((g) => g.finishedAt >= start);
  const tasks = [
    ["Win three matches", 3],
    ["Earn ten round MVPs", 10],
    ["Reach 90 ADR", 90],
  ] as const;
  function counts(pid: string) {
    const p = progress(week, pid);
    return [p.wins, p.stars, Math.max(0, ...week.map((g) => row(g, pid)?.dpr ?? 0))];
  }
  const points = usePoints(player).slice(-10);
  const latest = mine[0];
  const baseline = mine.slice(5);
  return (
    <>
      <label>
        Progress{" "}
        <select value={season} onChange={(e) => set(Number(e.target.value))}>
          <option value="0">All games</option>
          {premierSeasons.map((n) => (
            <option key={n} value={n}>
              Premier {n}
            </option>
          ))}
        </select>
      </label>
      <Unlock key={season} level={stats.level} id={id + ":" + season} />
      <div className="season-summary">
        <article className="hub-card hub-pass" data-number={player.number}>
          <img {...portrait(player)} alt="" />
          <div>
            <small>
              {season ? "S" + season : "Career"} · Level {stats.level} / {stats.title}
            </small>
            <h2>{player.name}</h2>
            <div className="pass-level">
              <progress aria-label="Progress to next level" value={stats.xp % 100} max={100} />{" "}
              <b>{stats.xp} XP</b>
              <span>
                {100 - (stats.xp % 100)} XP to level {stats.level + 1}
              </span>
            </div>
            <p>
              {mine.length} games · {stats.wins} wins · {stats.stars} MVPs
            </p>
            <a href={"#player/" + id}>Full player report →</a>
          </div>
        </article>
        <div className="season-insights">
          {latest ? (
            <a href={review(latest)}>
              <small>Latest match ↗</small>
              <strong>
                {mapLabel(latest.map)} · {latest.teamScore?.join("–") ?? "—"}
              </strong>
              <span>{latest.finishedAt.slice(0, 10)}</span>
            </a>
          ) : (
            <p>No matches in this period.</p>
          )}
          {record && (
            <a href={review(record)}>
              <small>Best ADR ↗</small>
              <strong>{row(record, id)?.dpr?.toFixed(1)}</strong>
              <span>
                {mapLabel(record.map)} · {record.finishedAt.slice(0, 10)}
              </span>
            </a>
          )}
        </div>
      </div>
      <h2>Form · last five vs earlier games</h2>
      <div className="hub-grid season-form">
        {(["dpr", "mvps", "flash_assist", "total_hs_kills"] as const).map((metric, i) => {
          const avg = (list: Game[]) => mean(list.flatMap((g) => row(g, id)?.[metric] ?? []));
          const now = avg(mine.slice(0, 5)),
            before = avg(baseline),
            delta = now != null && before != null ? now - before : null;
          return (
            <div className="hub-card" key={metric}>
              {["ADR", "MVPs", "Flash assists", "Headshot kills"][i]}
              <strong>{now?.toFixed(1) ?? "—"}</strong>
              {delta == null ? "No baseline" : (delta > 0 ? "↑ +" : delta < 0 ? "↓ " : "") + delta.toFixed(1)}
            </div>
          );
        })}
      </div>
      {!!points.length && (
        <div className="hub-card">
          <small>Recent Premier · all seasons</small>
          <h2>{points.at(-1)?.rating.toLocaleString()}</h2>
          <div className="hub-bars">
            {points.map((p) => (
              <span
                key={p.id}
                title={p.date + " · " + p.rating}
                style={{
                  height:
                    20 +
                    (70 * (p.rating - Math.min(...points.map((v) => v.rating)))) /
                      Math.max(
                        1,
                        Math.max(...points.map((v) => v.rating)) - Math.min(...points.map((v) => v.rating)),
                      ) +
                    "%",
                }}
              />
            ))}
          </div>
          <p>
            {points[0].rating} → {points.at(-1)?.rating} · {points.length} rated matches
          </p>
        </div>
      )}
      <details className="more-section">
        <summary>How XP works</summary>
        <p>
          10 XP per appearance, 10 per win and 2 per round MVP. Level up every 100 XP.{" "}
          {stats.nextRank
            ? `Next title · ${stats.nextRank[1]} at level ${stats.nextRank[0]}.`
            : "All titles unlocked."}
        </p>
      </details>
      <details className="more-section">
        <summary>Individual weekly goals</summary>
        <p>Since Monday {start.slice(0, 10)} UTC · completions across the roster</p>
        <div className="hub-grid">
          {tasks.map(([title, goal], i) => {
            const n = counts(id)[i];
            return (
              <div className="hub-card" key={title}>
                <small>{n >= goal ? "✓ Unlocked" : "In progress"}</small>
                <h3>{title}</h3>
                <progress value={Math.min(n, goal)} max={goal} />
                <p>
                  {+n.toFixed(1)} / {goal} · {players.filter((p) => counts(p.steamId)[i] >= goal).length} of{" "}
                  {players.length} earned
                </p>
              </div>
            );
          })}
        </div>
      </details>
      <details className="more-section">
        <summary>{season ? "Season " + season : "Career"} awards</summary>
        <button onClick={() => reveal(ceremony === 2 ? -1 : ceremony + 1)}>
          {["Start awards reveal", "Next award →", "Final award →", "Show all awards"][ceremony + 1]}
        </button>
        <div className="hub-grid">
          {(["wins", "stars", "xp"] as const).map((k, i) => {
            if (ceremony >= 0 && ceremony !== i) return null;
            const values = players.map((p) => ({ ...p, value: progress(pool, p.steamId)[k] }));
            const max = Math.max(...values.map((v) => v.value));
            return (
              <div className="hub-card" key={k + ceremony} aria-live="polite">
                {ceremony >= 0 &&
                  max > 0 &&
                  values
                    .filter((p) => p.value === max)
                    .map((p) => <img key={p.steamId} {...portrait(p)} width="135" alt="" />)}
                <small>
                  {["Most wins", "Most round MVPs", "Most XP"][i]} · {max}
                </small>
                <strong>
                  {max
                    ? values
                        .filter((p) => p.value === max)
                        .map((p) => p.name)
                        .join(" · ")
                    : "—"}
                </strong>
              </div>
            );
          })}
        </div>
      </details>
      <details className="more-section">
        <summary>Best highlights</summary>
        <PlayerHighlights player={player.name} />
      </details>
    </>
  );
}
export function Wrapped({ games, player }: Props) {
  const [period, set] = useState(games[0]?.finishedAt.slice(0, 7) ?? "");
  const dialog = useRef<HTMLDialogElement>(null);
  const [slide, go] = useState(0);
  const [message, notify] = useState("");
  const points = usePoints(player).filter((p) => p.date.startsWith(period));
  const pool = games.filter((g) => g.finishedAt.startsWith(period)),
    id = player.steamId;
  const ranked = best(pool, id);
  const clips = highlightLibrary
    .filter(
      (c) => c.player.toLowerCase() === player.name.toLowerCase() && pool.some((g) => ids(g).includes(c.matchId)),
    )
    .sort(compareHighlightQuality);
  const top = clips.find((c) => !isReverseClip(c)),
    fun = clips.find(isReverseClip);
  const maps = [...new Set(pool.map((g) => g.map).filter(Boolean))]
    .map((m) => ({ m, n: pool.filter((g) => g.map === m).length }))
    .sort((a, b) => b.n - a.n);
  const friends = players
    .filter((p) => p !== player)
    .map((p) => ({ p, n: pool.filter((g) => row(g, p.steamId)).length }))
    .sort((a, b) => b.n - a.n);
  const comeback = Math.max(
    0,
    ...points.map((p, i) => p.rating - Math.min(...points.slice(0, i + 1).map((a) => a.rating))),
  );
  const gameSlide = (g: Game, label: string) => ({
    label,
    value: mapLabel(g.map) + " · " + row(g, id)?.dpr?.toFixed(1) + " ADR",
    url: review(g),
  });
  const clipSlide = (c: typeof top, label: string) =>
    c ? [{ label, value: highlightTitle(c), url: "#highlights/" + c.matchId + "/" + highlightClipKey(c) }] : [];
  const plays = progress(pool, id);
  const slides: { label: string; value: string; url?: string }[] = [
    { label: "Win rate · scored matches", value: rate(pool) },
    { label: "Most played", value: maps.length ? mapLabel(maps[0].m) + " · " + maps[0].n + " games" : "—" },
    { label: "Most shared games", value: friends[0].n ? friends[0].p.name + " · " + friends[0].n : "—" },
    ...(ranked.length ? [gameSlide(ranked[0], "Best damage game")] : []),
    ...(ranked.length > 1 ? [gameSlide(ranked.at(-1)!, "Toughest damage game")] : []),
    ...(points.length > 1 ? [{ label: "Biggest rebound · recent Premier sample", value: "+" + comeback }] : []),
    ...clipSlide(top, "Play of the period"),
    ...clipSlide(fun, "Hall of Shame"),
    {
      label: "Your style · " + plays.stars + " round MVPs",
      value:
        pool.filter((g) => won(g)).length > pool.length * 0.6
          ? "Win machine"
          : plays.stars >= pool.length * 2
            ? "Star player"
            : pool.some((g) => (row(g, id)?.flash_assist ?? 0) >= 3)
              ? "Flash support"
              : "Team regular",
    },
  ];
  const item = slides[slide % slides.length];
  function save() {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const c = canvas.getContext("2d");
    if (!c) return;
    const grad = c.createLinearGradient(0, 0, 1200, 630);
    grad.addColorStop(0, "#154052");
    grad.addColorStop(1, "#020d18");
    c.fillStyle = grad;
    c.fillRect(0, 0, 1200, 630);
    c.fillStyle = "#8ef4ff";
    c.font = "bold 38px Arial";
    c.fillText("NUPIX   /   WRAPPED   " + period, 70, 95);
    c.font = "bold 70px Arial";
    c.fillStyle = "white";
    c.fillText(player.name, 70, 235);
    c.fillText(item.value, 70, 440, 1060);
    c.font = "34px Arial";
    c.fillStyle = "#ffac6f";
    c.fillText(item.label, 70, 335);
    c.fillText("nupix.vercel.app", 70, 565);
    const a = document.createElement("a");
    a.download = "Nupix-" + period + ".png";
    a.href = canvas.toDataURL();
    a.click();
    notify("Card ready");
  }
  return (
    <>
      <label>
        Year or month · UTC{" "}
        <select
          value={period}
          onChange={(e) => {
            set(e.target.value);
            go(0);
            notify("");
          }}
        >
          {[...new Set(games.flatMap((g) => [g.finishedAt.slice(0, 4), g.finishedAt.slice(0, 7)]))].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      {pool.length ? (
        <>
          <button onClick={() => dialog.current?.showModal()}>Play full screen ↗</button>
          <div className="slide-dots">
            {slides.map((s, i) => (
              <button
                key={s.label}
                aria-label={s.label}
                aria-pressed={slide % slides.length === i}
                onClick={() => go(i)}
              >
                ●
              </button>
            ))}
          </div>
          <dialog
            className="wrapped-show"
            ref={dialog}
            aria-label="Wrapped presentation"
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") go((slide + 1) % slides.length);
              if (e.key === "ArrowLeft") go((slide + slides.length - 1) % slides.length);
            }}
          >
            <div
              className="show-inner"
              style={{
                backgroundImage: "linear-gradient(110deg,#03131ff7,#071c32ad),url(" + mapPhoto(maps[0]?.m) + ")",
              }}
            >
              <div className="hub-line">
                <b>NUPIX / {period}</b>
                <button onClick={() => dialog.current?.close()}>Close ×</button>
              </div>
              <div className="show-body" key={item.label} aria-live="polite">
                <img {...portrait(player)} alt="" />
                <small>
                  {player.name} · {item.label}
                </small>
                <strong>{item.value}</strong>
                {item.url && <a href={item.url}>Revisit ↗</a>}
              </div>
              <progress aria-label="Slide" max={slides.length} value={(slide % slides.length) + 1} />
              <div className="hub-line">
                <button onClick={() => go((slide + slides.length - 1) % slides.length)}>← Previous</button>
                <button onClick={save}>Download card</button>
                <button onClick={() => go((slide + 1) % slides.length)}>Continue →</button>
              </div>
            </div>
          </dialog>
          <article
            key={item.label}
            className="hub-card recap"
            style={{
              backgroundImage: "linear-gradient(90deg,#04121dfc,#04121d9c), url(" + mapPhoto(maps[0]?.m) + ")",
            }}
          >
            <img className="recap-player" {...portrait(player)} alt="" />
            <small>
              {player.name} / {period} · {pool.length} matches
            </small>
            <h2>{item.label}</h2>
            <strong>{item.value}</strong>
            {item.url && <a href={item.url}>Revisit moment ↗</a>}
          </article>
          <div className="hub-line">
            <button onClick={() => go((slide + slides.length - 1) % slides.length)}>← Back</button>
            {(slide % slides.length) + 1} / {slides.length}
            <button onClick={() => go((slide + 1) % slides.length)}>Next →</button>
            <button onClick={save}>Save share card ↓</button>
            <span role="status">{message}</span>
          </div>
          <Recap slides={slides} />
        </>
      ) : (
        <p>No recorded matches.</p>
      )}
    </>
  );
}
