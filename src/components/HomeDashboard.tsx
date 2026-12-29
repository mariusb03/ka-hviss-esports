import { ArenaLights, FinalScore } from "./ResultScene";
import MatchLineup from "./MatchLineup";
import { weekOf } from "../data/edition";
import { RecapButton } from "../features/arcade";
import { HomeStory } from "../features/stories";

import { useEffect, useState } from "react";

import { Squad } from "./Squad";
import { Count } from "./Experience";
import { mapPhoto, portrait } from "../data/stage";

import archive from "virtual:nupix-dashboard-archive";
import { recentForm } from "../data/dashboard";
import type { MatchFeed } from "../data/feeds";
import { formatDate, mapLabel } from "../data/match-format";
import { players } from "../data/players";
import { matchSummary, matchTeams } from "../data/team-match";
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
  const [failed, setFailed] = useState<string>();
  if (!clip) return <p className="home-state">No clips yet.</p>;
  return (
    <figure className="home-clip">
      <img
        src={clip.posterSrc && failed !== clip.posterSrc ? clip.posterSrc : mapPhoto(clip.map)}
        onError={() => setFailed(clip.posterSrc)}
        alt=""
        width="640"
        height="360"
        loading="lazy"
      />
      <span aria-hidden="true" />
      <figcaption>
        <strong>{clip.title}</strong>
        {[clip.map && mapLabel(clip.map), clip.round && `Round ${clip.round}`].filter(Boolean).join(" · ")}
      </figcaption>
    </figure>
  );
}

function Feature(props: { feed: MatchFeed; story: React.ReactNode }) {
  return <Result key={recentForm(props.feed.data ?? [])[0]?.id} {...props} />;
}
function Result({ feed, story }: { feed: MatchFeed; story: React.ReactNode }) {
  const form = recentForm(feed.data ?? []);
  const game = form[0];
  const [progress] = useState(() => {
    try {
      const [day, value] = localStorage.getItem("nupix:week")?.split("/") ?? [];
      if (day === weekOf(new Date().toISOString()) && /^[0-3]$/.test(value)) return value;
    } catch {
      /* optional */
    }
  });
  const [fresh] = useState(() => {
    try {
      return localStorage.getItem("nupix:last-result") !== game?.id;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (game)
      try {
        localStorage.setItem("nupix:last-result", game.id);
      } catch {
        /* Optional. */
      }
  }, [game]);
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
    .flatMap((player) => {
      const line = game.stats.find((s) => s.steam64_id === player.steamId);
      return line ? [{ player, line }] : [];
    })
    .sort((a, b) => (b.line.total_kills ?? -1) - (a.line.total_kills ?? -1))
    .slice(0, 2);
  const outcomes = form.map((g) => matchSummary(g).outcome);
  const scored = outcomes.filter((o) => o !== "Unknown").length;
  const wins = outcomes.filter((o) => o === "Win").length;
  const losses = outcomes.filter((o) => o === "Loss").length;
  const moment = archive.moments[game.id];
  return (
    <div className="match-spread">
      <section className="match-cover" data-outcome={outcome} data-fresh={fresh}>
        <div className="arena-photo" style={{ backgroundImage: "url(" + mapPhoto(game.map_name) + ")" }} />
        <ArenaLights />
        <a className="cover-score" href={"#review-" + game.id}>
          <small>Latest match · {formatDate(game.finished_at, "en-GB")}</small>
          <h2>{mapLabel(game.map_name)}</h2>
          <div>
            <FinalScore score={score} /> <em data-result={outcome}>{outcome}</em>
          </div>
          <b>Review match →</b>
        </a>
        <div className="match-lineup">
          {squad.map(({ player: p, line }) => (
            <a
              key={p.steamId}
              className="cover-player"
              aria-label={
                p.name +
                " · " +
                (line.total_kills ?? "—") +
                " kills · " +
                (line.total_deaths ?? "—") +
                " deaths · Match stats"
              }
              href={"#review-" + game.id + "/stats?player=" + p.steamId}
            >
              <img {...portrait(p)} alt="" />
              <span>
                {p.name}
                <small>
                  {line.total_kills ?? "—"} K · {line.total_deaths ?? "—"} D
                </small>
              </span>
            </a>
          ))}
        </div>
      </section>
      <section className="recent-panel">
        <h2>
          <a href="#matches">
            Recent matches <span aria-hidden="true">↗</span>
          </a>
        </h2>
        <div className="home-streak" aria-label="Recent results, newest first">
          <strong>
            {wins}W · {scored - wins - losses}D · {losses}L
          </strong>
          {form.map((g, i) => (
            <a
              key={g.id}
              href={"#review-" + g.id}
              data-outcome={outcomes[i]}
              aria-label={mapLabel(g.map_name) + " · " + matchSummary(g).score + " · " + formatDate(g.finished_at)}
              title={mapLabel(g.map_name) + " " + matchSummary(g).score}
            >
              {outcomes[i] === "Unknown" ? "?" : outcomes[i][0]}
            </a>
          ))}
        </div>
        <RecentMatches {...feed} data={form} />
      </section>
      <MatchLineup game={game} />
      <div className="arc-strip">
        <a href={"#review-" + game.id + "/stats"}>Full scoreboard ↗</a>
        <RecapButton
          key={game.id}
          id={game.id}
          map={game.map_name}
          rows={game.stats}
          result={outcome === "Unknown" ? "Result pending" : outcome}
          score={outcome === "Unknown" ? "—" : score}
        />
        <a href="#hub?tab=arcade">
          Arcade {progress ? <small> · Last seen {progress}/3</small> : <span> · Squad challenges</span>} ↗
        </a>
      </div>
      <Squad matches={form} />
      {story}
      <section className="form-summary">
        <h2>Team form</h2>
        <div className="form-rate">
          <strong>{scored ? Math.round((100 * wins) / scored) + "%" : "—"}</strong>
          <span>
            Win rate
            <br />
            {scored} of {form.length} scored
          </span>
        </div>
        <dl>
          {[
            ["Wins", wins],
            ["Draws", scored - wins - losses],
            ["Losses", losses],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <small>Round margin · last {form.length}, newest first</small>
        <div className="form-run">
          {form.map((g, index) => {
            const r = matchSummary(g);
            const { main, opponent } = matchTeams(g);
            const margin = main && opponent ? main.score - opponent.score : null;
            const delta = margin === null ? "—" : (margin > 0 ? "+" : "") + margin;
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
                style={{ "--beat": index } as React.CSSProperties}
                data-latest={g === game}
                data-finished={g.finished_at}
                data-tip={title}
                title={title}
                aria-label={title + " · Round margin " + delta}
                href={"#review-" + g.id}
              >
                <span>{r.outcome === "Unknown" ? "?" : r.outcome[0]}</span>
                <b>{delta}</b>
              </a>
            );
          })}
        </div>
      </section>
      <a className="moment-panel" href={moment?.href ?? "#highlights"}>
        <h2>{moment ? "Moment of the match" : "Latest highlight"}</h2>
        <Clip clip={moment ?? highlights.latest} />
      </a>
    </div>
  );
}
export default function HomeDashboard({ feed }: { feed: MatchFeed }) {
  const [me, selectMe] = useState(() => {
    try {
      return players.find((p) => p.steamId === localStorage.getItem("nupix:me"));
    } catch {
      /* optional */
    }
  });
  const story = feed.data?.length ? (
    <HomeStory
      me={me}
      choose={(id) => {
        selectMe(players.find((p) => p.steamId === id));
        try {
          localStorage.setItem("nupix:me", id);
        } catch {
          /* Session only. */
        }
      }}
      games={feed.data.map((g) => ({
        id: g.id,
        key: g.data_source + ":" + g.id,
        finishedAt: g.finished_at,
        mode: g.data_source,
        map: g.map_name,
        stats: g.stats,
      }))}
    />
  ) : null;
  return (
    <section id="home" className="home-dashboard" aria-labelledby="home-title">
      <Feature feed={feed} story={story} />
      {!recentForm(feed.data ?? []).length && <Squad matches={[]} />}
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
    </section>
  );
}
