import TeamPulse from "./TeamPulse";
import { useState } from "react";
import Digest from "./Digest";
import { Squad } from "./Squad";
import { Count } from "./Experience";
import { mapPhoto, portrait } from "../data/stage";
import type { ReactNode } from "react";
import archive from "virtual:nupix-dashboard-archive";
import { recentForm } from "../data/dashboard";
import type { MatchFeed } from "../data/feeds";
import { formatDate, formatMapName, mapLabel } from "../data/match-format";
import { players } from "../data/players";
import { matchSummary } from "../data/team-match";
import "./HomeDashboard.css";

const { highlights, reverse } = archive;
const totals = [
  ["Archived matches", archive.matchCount, "#hub?tab=replays"],
  ["Highlights", highlights.count, "#highlights"],
  ["Reverse highlights", reverse.count, "#highlights?view=reverse"],
  ["Players", players.length, "#teams"],
] as const;

const icons = {
  matches: "M2 12h5l3-8 4 16 3-8h5",
  highlights: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM10 9l5 3-5 3Z",
  reverse: "M3 11a9 9 0 1 1 2 7M3 5v6h6M12 8v5m0 3v.2",
  roster: "M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M9 4a3.5 3.5 0 1 0 .1 0M16 4a3.5 3.5 0 0 1 0 7m2 3q4 1 4 6",
  leaders: "M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3q0 7 5 7m9-7h4q0 7-5 7m-4 2v6m-4 0h8",
};

function Card({
  icon,
  title,
  description,
  href,
  children,
}: {
  icon: keyof typeof icons;
  title: string;
  description: string;
  href: string;
  children: ReactNode;
}) {
  return (
    <a className={`home-card home-card--${icon}`} href={href} aria-labelledby={`home-${icon}`}>
      <h2 id={`home-${icon}`}>
        <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true">
          <path d={icons[icon]} />
        </svg>
        {title}
        <svg className="home-card__arrow" width="30" height="30" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14m-6-6 6 6-6 6" />
        </svg>
      </h2>
      <p>{description}</p>
      {children}
    </a>
  );
}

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
          <img key={p.steamId} {...portrait(p)} alt={p.name} />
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
            <small>Form · newest first</small>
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
      return localStorage.getItem("nupix:compact") === "1";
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
    return ["first", "tv", "weekly", "lineup"];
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
      <header className="home-welcome">
        <div>
          <p>Counter-Strike 2 · Norway</p>
          <h1 id="home-title">
            {me ? "Welcome back, " : "Welcome to "}
            <span>{me?.name ?? "Nupix"}.</span>
          </h1>
          <p>Every match. Every moment. One team.</p>
        </div>
        <dl>
          {totals.map(([label, count, href]) => (
            <div key={label}>
              <dt>
                <a href={href} aria-label={"Browse " + label}>
                  {label}
                </a>
              </dt>
              <dd>
                <Count value={Number(count)} />
              </dd>
            </div>
          ))}
        </dl>
      </header>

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

      <a className="hub-door" href="#hub">
        <strong>{me ? me.name + "’s season" : "Team hub"} ↗</strong>
        <span>My season · Chemistry · Heatmaps · Studio · Wrapped</span>
      </a>
      <div className="home-grid">
        <Card
          icon="matches"
          href="#matches"
          title="Matches"
          description="Recent results, stats and round replays."
        >
          <span>Browse all results →</span>
        </Card>
        <Card
          icon="highlights"
          href="#highlights"
          title="Highlights"
          description="Clutches, aces and opening kills."
        >
          <span>Explore gallery →</span>
        </Card>
        <Card
          icon="reverse"
          href="#highlights?view=reverse"
          title="Reverse highlights"
          description="Whiffs, team flashes and more."
        >
          <Clip clip={reverse.latest} />
        </Card>
        <Card
          icon="roster"
          href="#teams"
          title="Roster"
          description="Explore player reports and compare teammates."
        >
          <div className="roster-shortcut">
            <strong>0{players.length}</strong>
            <span>
              Player cards
              <br />
              Form · trophies · KAST
            </span>
          </div>
        </Card>
        <Card
          icon="leaders"
          href="#leaderboards"
          title="Leaderboards"
          description="Top performers across archived matches."
        >
          {archive.leaders.length ? (
            <ul className="home-leaders">
              {archive.leaders.map(({ label, names, value }) => (
                <li key={label}>
                  <span>{label}</span>
                  <strong>{names}</strong>
                  <b>{value}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="home-state">No rankings yet.</p>
          )}
        </Card>
      </div>
    </section>
  );
}
