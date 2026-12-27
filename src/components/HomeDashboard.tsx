import TeamPulse from "./TeamPulse";
import { useState } from "react";
import Digest from "./Digest";
import { Squad } from "./Squad";
import { Count } from "./Experience";
import { mapPhoto, portrait } from "../data/stage";

import archive from "virtual:nupix-dashboard-archive";
import { recentForm } from "../data/dashboard";
import type { MatchFeed } from "../data/feeds";
import { formatDate, formatMapName, mapLabel } from "../data/match-format";
import { players } from "../data/players";
import { matchSummary } from "../data/team-match";
import "./HomeDashboard.css";

const { highlights, reverse } = archive;
const shortcuts = [
  ["Matches", "Archived matches", archive.matchCount, "#matches"],
  ["Highlights", "Clips", highlights.count, "#highlights"],
  ["Reverse highlights", "Clips", reverse.count, "#highlights?view=reverse"],
  ["Roster", "Players", players.length, "#teams"],
  ["Leaderboards", "Rankings", null, "#leaderboards"],
] as const;

function RecentMatches({ data = [], loading, error }: MatchFeed) {
  if (loading || error || !data.length) {
    return (
      <p className="home-state" role="status">
        {loading
          ? "Loading recent matches…"
          : error
            ? "Recent matches are unavailable."
            : "No recent team matches."}
      </p>
    );
  }
  return (
    <ul className="home-results">
      {data.slice(data.length > 1 ? 1 : 0, 4).map((match) => {
        const { score, outcome } = matchSummary(match);
        const radar = mapPhoto(match.map_name);
        return (
          <li key={match.id}>
            <a href={"#review-" + match.id}>
              {radar && <img width="48" height="48" src={radar} alt="" />}
              <div>
                <strong>{mapLabel(match.map_name)}</strong>
                <time dateTime={match.finished_at}>{formatDate(match.finished_at, "en-GB")}</time>
              </div>
              <span className={`match-result match-result--${outcome.toLowerCase()}`}>{outcome}</span>
              <b>{score}</b>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function Clip({ clip }: { clip?: typeof highlights.latest }) {
  if (!clip) return <p className="home-state">No clips yet.</p>;
  return (
    <figure className="home-clip">
      {clip.posterSrc && <img src={clip.posterSrc} alt="" width="640" height="360" loading="lazy" />}
      <span aria-hidden="true" />
      <figcaption>
        <strong>{clip.title}</strong>
        {[clip.map && mapLabel(clip.map), clip.round && `Round ${clip.round}`].filter(Boolean).join(" · ")}
      </figcaption>
    </figure>
  );
}

function Feature({ feed }: { feed: MatchFeed }) {
  const form = recentForm(feed.data ?? []);
  const game = form[0];
  if (!game)
    return feed.error ? (
      <div className="quiet">
        Latest result unavailable.{" "}
        <button className="surface-button" onClick={feed.retry}>
          Retry
        </button>
      </div>
    ) : feed.loading ? (
      <div className="shimmer" role="status">
        Loading latest match…
      </div>
    ) : (
      <p className="home-state" role="status">
        No recent team matches.
      </p>
    );
  const { score, outcome } = matchSummary(game);

  const squad = players
    .filter((p) => game.stats.some((s) => s.steam64_id === p.steamId))
    .slice(0, 2)
    .reverse();
  const moment = archive.moments[game.id];
  return (
    <>
      <section
        className="match-cover"
        style={{
          backgroundImage:
            "url(" +
            (formatMapName(game.map_name).toLowerCase() === "nuke"
              ? "/stage/nuke-hero.jpg"
              : mapPhoto(game.map_name)) +
            ")",
        }}
      >
        {squad.map((p) => (
          <div className="cover-player" key={p.steamId}>
            <img {...portrait(p)} alt={p.name} />
            <span aria-hidden="true">
              {p.name} · {p.number}
            </span>
          </div>
        ))}
        <a href={"#review-" + game.id}>
          <small>Latest match · {formatDate(game.finished_at, "en-GB")}</small>
          <h2>{mapLabel(game.map_name)}</h2>
          <div>
            {score} <em data-result={outcome}>{outcome}</em>
          </div>
          <b>Review match →</b>
        </a>
      </section>
      <div className="match-spread">
        <section>
          <h2>
            <a href="#matches">Recent matches</a>
          </h2>
          <RecentMatches {...feed} data={form} />
          <div className="form-summary">
            <small>Last {form.length} · newest first</small>
            <div className="form-run">
              {form.map((g) => {
                const r = matchSummary(g);
                const title =
                  (g === game ? "Latest · " : "") +
                  formatDate(g.finished_at, "en-GB") +
                  " · " +
                  mapLabel(g.map_name) +
                  " " +
                  r.score +
                  " · " +
                  r.outcome;
                return (
                  <a
                    key={g.id}
                    data-form={r.outcome}
                    data-latest={g === game}
                    data-finished={g.finished_at}
                    data-tip={title}
                    title={title}
                    aria-label={title}
                    href={"#review-" + g.id}
                  >
                    {r.outcome === "Unknown" ? "?" : r.outcome[0]}
                  </a>
                );
              })}
            </div>
          </div>
        </section>
        <a href={moment?.href ?? "#highlights"}>
          <h2>{moment ? "Moment of the match" : "Latest highlight"}</h2>
          <Clip clip={moment ?? highlights.latest} />
        </a>
      </div>
    </>
  );
}
export default function HomeDashboard({ feed }: { feed: MatchFeed }) {
  const [compact, toggle] = useState(() => {
    try {
      return localStorage.getItem("nupix:compact") !== "0";
    } catch {
      return false;
    }
  });
  const [widgets, update] = useState<string[]>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("nupix:widgets") ?? "null");
      if (Array.isArray(v)) return v;
    } catch {
      /* optional */
    }
    return ["first"];
  });
  const options = {
    lineup: "Full lineup",
    first: "Latest result first",
    tv: "Nupix TV",
    weekly: "Weekly magazine",
    awards: "Season awards",
    maps: "Heatmaps",
    studio: "Studio",
    chemistry: "Chemistry",
    replays: "Replay desk",
  };
  let me;
  try {
    me = players.find((p) => p.steamId === localStorage.getItem("nupix:me"));
  } catch {
    /* optional */
  }
  return (
    <section id="home" className="home-dashboard" aria-labelledby="home-title">
      {widgets.includes("first") && <Feature feed={feed} />}
      <header className="home-index">
        <h1 id="home-title">
          {me ? "Welcome back, " : "Welcome to "}
          {me?.name ?? "Nupix"}.
        </h1>
        <a href="#hub">Team hub →</a>
      </header>
      <nav className="home-directory" aria-label="Explore Nupix">
        {shortcuts.map(([title, label, count, href]) => (
          <a key={title} href={href}>
            <h2>{title}</h2>
            <span>
              {count !== null && <Count value={count} />} {label} ↗
            </span>
          </a>
        ))}
      </nav>
      {widgets.includes("lineup") && <Squad matches={feed.data ?? []} />}
      <div className="pills home-pins">
        {Object.entries(options)
          .filter(([k]) => widgets.includes(k) && !["first", "lineup"].includes(k))
          .map(([k, v]) => (
            <a key={k} href={"#hub?tab=" + k}>
              {v} ↗
            </a>
          ))}
        <details>
          <summary>Customize Home</summary>
          {Object.entries(options).map(([k, v]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={widgets.includes(k)}
                onChange={() => {
                  const a = widgets.includes(k) ? widgets.filter((x) => x !== k) : [...widgets, k];
                  update(a);
                  try {
                    localStorage.setItem("nupix:widgets", JSON.stringify(a));
                  } catch {
                    /*session*/
                  }
                }}
              />
              {v}
            </label>
          ))}
        </details>
      </div>
      <div className="home-tools">
        <button
          aria-pressed={compact}
          onClick={() => {
            toggle(!compact);
            try {
              localStorage.setItem("nupix:compact", compact ? "0" : "1");
            } catch {
              /* session */
            }
          }}
        >
          {compact ? "Show digest" : "Hide digest"}
        </button>
      </div>
      {!compact && <Digest />}
      {!compact && feed.data && <TeamPulse games={feed.data} />}

      {!widgets.includes("first") && <Feature feed={feed} />}
    </section>
  );
}
