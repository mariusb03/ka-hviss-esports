import { useState, type PointerEvent } from "react";
import { players } from "../data/players";
import { portrait } from "../data/stage";
import type { RosterRating } from "../data/premier";
import type { TeamMatch } from "../data/team-match";

import { Count } from "./Experience";

import "./Squad.css";
function move(e: PointerEvent<HTMLElement>) {
  if (
    document.documentElement.dataset.reduce === "true" ||
    e.pointerType !== "mouse" ||
    matchMedia("(prefers-reduced-motion:reduce)").matches
  )
    return;
  const el = e.currentTarget,
    r = el.getBoundingClientRect();
  el.style.setProperty("--x", String((e.clientX - r.left) / r.width - 0.5));
  el.style.setProperty("--y", String((e.clientY - r.top) / r.height - 0.5));
}
function reset(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty("--x");
  e.currentTarget.style.removeProperty("--y");
}
export function Squad({ matches }: { matches: TeamMatch[] }) {
  return (
    <section className="squad" aria-label="Full lineup">
      <header>
        <h2>Full lineup</h2>
        <span>{matches.length ? "Mean ADR · last " + matches.length + " team matches" : "Nupix roster"}</span>
        <a href="#teams">Roster ↗</a>
      </header>
      <div className="squad-stage" onPointerMove={move} onPointerLeave={reset}>
        {players.map((p) => {
          const lines = matches.flatMap((m) => m.stats.filter((s) => s.steam64_id === p.steamId));
          const damage = lines.flatMap((l) =>
            typeof l.dpr === "number" && Number.isFinite(l.dpr) ? [l.dpr] : [],
          );
          const mean = damage.length ? Math.round(damage.reduce((sum, x) => sum + x, 0) / damage.length) : null;
          return (
            <a key={p.steamId} href={"#player/" + p.steamId}>
              <div>
                <i aria-hidden="true">{p.number}</i>
                <img {...portrait(p)} alt="" />
              </div>
              <strong>{p.name}</strong>
              {!!matches.length && (
                <small>
                  {mean === null ? "—" : mean} ADR{" "}
                  <span>
                    · {lines.length} {lines.length === 1 ? "game" : "games"}
                  </span>
                </small>
              )}
            </a>
          );
        })}
      </div>
    </section>
  );
}
export function Deck({ stats }: { stats: RosterRating[] }) {
  const [backs, setBacks] = useState<string[]>([]);
  return (
    <div className="deck">
      {players.map((p, i) => {
        const data = stats.find((r) => r.steamId === p.steamId),
          aim = data?.overview?.aim,
          util = data?.overview?.utility;
        const role =
          aim == null || util == null
            ? "Player"
            : Math.abs(aim - util) < 6
              ? "All-rounder"
              : aim > util
                ? "Sharpshooter"
                : "Support";
        const points = data?.history.slice(-10) ?? [],
          ratings = points.map((v) => v.rating),
          min = Math.min(...ratings),
          range = Math.max(...ratings) - min;
        const back = backs.includes(p.steamId);
        const recent = points.slice(-5).reverse();
        return (
          <article
            data-hot={recent.length >= 3 && recent.slice(-3).every((g) => g.outcome.toLowerCase() === "win")}
            className="deck-item"
            key={p.steamId}
          >
            <button
              type="button"
              aria-pressed={back}
              aria-label={"Flip " + p.name + " card"}
              onClick={() => setBacks(back ? backs.filter((id) => id !== p.steamId) : [...backs, p.steamId])}
              className="collectible"
              onPointerMove={move}
              onPointerLeave={reset}
              key={p.steamId}
              style={{
                borderColor: "var(--tint)",
                ...{
                  "--tint": [
                    "#88e4fd",
                    "#ffc44e",
                    "#ec95fb",
                    "#ffa38b",
                    "#83f5ce",
                    "#bda2ff",
                    "#9dbbff",
                    "#f598ae",
                  ][i],
                },
              }}
            >
              {back ? (
                <span className="card-rear">
                  <span
                    aria-hidden="true"
                    className="rear-view"
                    style={{
                      backgroundImage: 'url("' + p.image.replace("/players/", "/turns/") + '")',
                      backgroundPosition: p.number === "07" ? "2% 88%" : "2% 82%",
                    }}
                  />
                  <b>{p.name}</b>
                  <span>Premier · {data?.currentRating?.toLocaleString("en-US") ?? "—"}</span>
                  <span>
                    Peak in last {points.length} ·{" "}
                    {points.length ? Math.max(...ratings).toLocaleString("en-US") : "—"}
                  </span>
                  <span>
                    Aim {aim?.toFixed(1) ?? "—"} · Utility {util?.toFixed(1) ?? "—"}
                  </span>
                  <span>
                    Leetify ·{" "}
                    {data?.overview?.recentLeetify == null ? "—" : (data.overview.recentLeetify * 100).toFixed(2)}
                  </span>
                  <span>Latest first · {recent.map((r) => r.outcome[0]?.toUpperCase()).join(" ")}</span>
                </span>
              ) : (
                <>
                  <span>🇳🇴 Norway · {role}</span>
                  <strong className="premier-seal">
                    {data?.currentRating ? <Count value={data.currentRating} /> : "—"}
                  </strong>
                  <img {...portrait(p)} alt="" />
                  <b style={{ transform: "rotate(" + (-5 + (i % 4) * 2) + "deg)" }} className="card-name">
                    {p.name}
                  </b>
                  {ratings.length > 1 && (
                    <svg
                      viewBox="0 0 160 28"
                      role="img"
                      aria-label={"Premier trend, " + ratings[0] + " to " + ratings.at(-1)}
                    >
                      <polyline
                        points={ratings
                          .map((n, j) =>
                            [
                              2 + (j * 156) / (ratings.length - 1),
                              range ? 25 - (22 * (n - min)) / range : 14,
                            ].join(","),
                          )
                          .join(" ")}
                        stroke="currentColor"
                        strokeWidth="2"
                        fill="none"
                      />
                    </svg>
                  )}
                  <small>
                    Aim {aim?.toFixed(0) ?? "—"} · Utility {util?.toFixed(0) ?? "—"}
                  </small>
                </>
              )}
              <small>{back ? "↻ Front" : "↻ Flip for stats"}</small>
            </button>
            <a className="card-report" href={"#player/" + p.steamId}>
              View report →
            </a>
          </article>
        );
      })}
    </div>
  );
}
