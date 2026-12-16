import { isFlag, usePreference } from "./usePreference";
import { useEffect, useState, type PointerEvent } from "react";
import { players } from "../data/players";
import { portrait, mapPhoto } from "../data/stage";
import type { RosterRating } from "../data/premier";
import { matchSummary, type TeamMatch } from "../data/team-match";
import { formatLeetifyRating, mapLabel } from "../data/match-format";
import { Count } from "./Experience";
import { TrophyIcon } from "@phosphor-icons/react";
import "./Squad.css";
function move(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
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
  const [secret, reveal] = useState(0);
  const [index, rotate] = useState(0),
    [paused, pause] = usePreference("nupix:pause-results", false, isFlag);
  const latest = matches[0];
  const loss = matches.findIndex((m) => matchSummary(m).outcome !== "Win");
  const wins = loss < 0 ? matches.length : loss;
  const [now] = useState(Date.now);
  const week = matches.filter((m) => Date.parse(m.finished_at) >= now - 7 * 86400000);
  const board = players
    .flatMap((p) => {
      const scores = week.flatMap((m) => {
        const v = m.stats.find((r) => r.steam64_id === p.steamId)?.leetify_rating;
        return v == null ? [] : [v];
      });
      return scores.length
        ? [{ ...p, avg: scores.reduce((a, b) => a + b, 0) / scores.length, count: scores.length }]
        : [];
    })
    .sort((a, b) => b.avg - a.avg);
  const star = board[0];
  const tier = matches.flatMap((m) =>
    m.stats.flatMap((r) => {
      const p = players.find((p) => p.steamId === r.steam64_id);
      return p &&
        r.cs_rating_after != null &&
        r.cs_rating_before != null &&
        r.cs_rating_before > 0 &&
        Math.floor(r.cs_rating_after / 5000) > Math.floor(r.cs_rating_before / 5000)
        ? [{ name: p.name, rating: r.cs_rating_after, id: m.id }]
        : [];
    }),
  )[0];
  const headlines = matches.slice(0, 5);
  useEffect(() => {
    if (
      document.documentElement.dataset.reduce === "true" ||
      paused ||
      headlines.length < 2 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const id = setInterval(
      () => document.documentElement.dataset.reduce !== "true" && rotate((i) => (i + 1) % headlines.length),
      6000,
    );
    return () => clearInterval(id);
  }, [paused, headlines.length]);
  const current = headlines[index] ?? latest;
  return (
    <section aria-label="Team activity" className="squad">
      <div
        className="squad-stage"
        onPointerMove={move}
        onPointerLeave={reset}
        style={{
          backgroundImage:
            'linear-gradient(0deg,#03141e 1%,transparent 72%),url("' +
            (latest ? mapPhoto(latest.map_name) : "/burst.webp") +
            '")',
        }}
      >
        {players.map((p) => (
          <a href={"#player/" + p.steamId} key={p.steamId}>
            <img {...portrait(p)} alt="" />
            <span>{p.name}</span>
          </a>
        ))}
      </div>
      {current && (
        <div className="ticker">
          <b>Recent results</b>
          <a key={current.id} href={"#review-" + current.id} onFocus={() => pause(true)}>
            {mapLabel(current.map_name)} · {matchSummary(current).score} · {matchSummary(current).outcome}
          </a>
          <button onClick={() => pause(!paused)}>{paused ? "Resume" : "Pause"}</button>
          <button onClick={() => rotate((i) => (i + 1) % headlines.length)}>Next →</button>
        </div>
      )}
      <div className="activity">
        <button onClick={() => reveal((v) => (v + 1) % 4)} className={wins >= 3 ? "hot" : ""}>
          {secret === 3
            ? "Eight online. Still need one."
            : latest
              ? wins
                ? wins === 1
                  ? "Won last match"
                  : wins + " straight wins"
                : week.filter((m) => matchSummary(m).outcome === "Win").length +
                  " wins in " +
                  week.length +
                  " recent games"
              : "Nupix · Norway"}
        </button>
        {star && (
          <a href={"#player/" + star.steamId}>
            <TrophyIcon weight="fill" /> Seven-day leader · {star.name} {formatLeetifyRating(star.avg)}{" "}
            <small>
              Mean Leetify · {star.count} of {week.length} recent matches
            </small>
          </a>
        )}
        {tier && (
          <a href={"#review-" + tier.id}>
            {tier.name} · Rank up<small>{tier.rating.toLocaleString("en-US")} Premier</small>
          </a>
        )}
        {matches.slice(1, tier ? 2 : 3).map((m) => {
          const top = m.stats
            .filter((r) => players.some((p) => p.steamId === r.steam64_id) && r.cs_rating_change != null)
            .sort((a, b) => b.cs_rating_change! - a.cs_rating_change!)[0];
          return (
            <a key={m.id} href={"#review-" + m.id}>
              {mapLabel(m.map_name)} · {matchSummary(m).score}
              <small>
                {top && top.cs_rating_change! > 0
                  ? top.name + " +" + top.cs_rating_change + " Premier"
                  : matchSummary(m).outcome}
              </small>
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
