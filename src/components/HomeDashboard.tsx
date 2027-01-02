import { useSwipe } from "../hooks/use-swipe";
import { sessionLink } from "../data/sessions";
import { RankMoment, usePublishBadge } from "../features/ranked";
import { loadTeamHistory } from "../data/team-history";
import { useResource } from "../data/use-resource";
import { identity } from "../data/identity";
import { ArenaLights, FinalScore } from "./ResultScene";
import { Lineup, Results, Moment } from "../features/home";
import { weekOf } from "../data/edition";
import { RecapButton } from "../features/arcade";
import { HomeStory } from "../features/stories";

import { useEffect, useState } from "react";

import { Count } from "./Experience";
import { mapPhoto, portrait } from "../data/stage";

import archive from "virtual:nupix-dashboard-archive";
import { recentForm } from "../data/dashboard";
import type { MatchFeed } from "../data/feeds";
import { formatDate, mapLabel } from "../data/match-format";
import { players } from "../data/players";
import { matchTeams, matchSummary, type TeamMatch } from "../data/team-match";
import "./HomeDashboard.css";
import "../features/home/matchday.css";

const { highlights, reverse } = archive;
const shortcuts = [
  ["Matches", "Archived matches", archive.matchCount, "#matches"],
  ["Highlights", "Clips", highlights.count, "#highlights"],
  ["Reverse highlights", "Clips", reverse.count, "#highlights?view=reverse"],
  ["Roster", "Players", players.length, "#teams"],
  ["Leaderboards", "Rankings", null, "#leaderboards"],
] as const;

function Result({
  feed,
  game,
  form,
  select,
  story,
  viewer,
}: {
  feed: MatchFeed;
  game?: TeamMatch;
  form: TeamMatch[];
  select: (id: string) => void;
  story: React.ReactNode;
  viewer?: string;
}) {
  const latest = form[0];
  const swipe = useSwipe((offset) => {
    const index = form.findIndex((m) => m.id === game?.id);
    const target = form[index + offset];
    if (index >= 0 && target) select(target.id);
  });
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
      return localStorage.getItem("nupix:last-result") !== latest?.id;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (latest)
      try {
        localStorage.setItem("nupix:last-result", latest.id);
      } catch {
        /* Optional. */
      }
  }, [latest]);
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
        <span className="loading-signal">
          <img src="/nupix-icon.webp" alt="" width="28" height="28" /> Loading latest match…
        </span>
      </div>
    ) : (
      <p className="home-state" role="status">
        <span>No recent team matches.</span> <a href="#matches">Browse match history →</a>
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
  const history = form.filter((g) => g.id === game.id || Date.parse(g.finished_at) < Date.parse(game.finished_at));
  const top = squad[0]?.line.total_kills;
  const headline =
    top != null && top > 0 && squad[1]?.line.total_kills === top
      ? top + " kills each"
      : outcome === "Draw"
        ? "Level at the finish"
        : outcome === "Unknown"
          ? "Score pending"
          : top != null && top > 0
            ? (top >= 25 ? "Heavy hitter · " : "Top frag · ") + top + " kills"
            : null;
  return (
    <div className="match-spread">
      <section
        key={"hero-" + game.id}
        className="match-cover"
        {...swipe}
        data-map={game.map_name}
        data-standout={top != null && top >= 25}
        data-outcome={outcome}
        data-fresh={fresh && latest === game}
      >
        <div className="arena-photo" style={{ backgroundImage: "url(" + mapPhoto(game.map_name) + ")" }} />
        <ArenaLights />
        <a className="cover-score" href={"#review-" + game.id}>
          <small>
            {latest === game ? "Latest match" : "Selected match"} · {formatDate(game.finished_at, "en-GB")}
          </small>
          <h2>{mapLabel(game.map_name)}</h2>
          <div>
            <FinalScore score={score} /> <em data-result={outcome}>{outcome}</em>
          </div>
          <b>Review match →</b>
        </a>
        <div className="match-lineup">
          {headline && <b className="cover-call">{headline}</b>}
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
      <p className="sr-only" role="status">
        {mapLabel(game.map_name)} · {score} · {outcome} · {formatDate(game.finished_at)}
      </p>
      <Results form={form} selected={game.id} select={select} />
      <div className="arc-strip">
        <Moment key={"film-" + game.id} id={game.id} />
        {(!viewer || game.stats.some((p) => p.steam64_id === viewer)) && (
          <a href={"#review-" + game.id + "/debrief" + (viewer ? "?player=" + viewer : "")}>
            {viewer ? "Your" : "Player"} debrief ↗
          </a>
        )}
        <a href={"#review-" + game.id + "/stats"}>Full scoreboard ↗</a>
        <a href={sessionLink(game.id)}>Session report ↗</a>
        <RecapButton
          summary={game}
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
      {story}
      <Lineup game={game} history={history} />
    </div>
  );
}
export default function HomeDashboard({ feed }: { feed: MatchFeed }) {
  const [me] = useState(identity);
  const storyKey = "nupix:story-player:" + (me?.steamId ?? "guest");
  const [storyPlayer, selectMe] = useState(() => {
    try {
      const id = sessionStorage.getItem(storyKey);
      return players.find((p) => p.steamId === id) ?? me;
    } catch {
      return me;
    }
  });
  const [selected, select] = useState("");
  const form = recentForm(feed.data ?? []);
  const game = form.find((g) => g.id === selected) ?? form[0];
  const ranked = useResource(game || me ? loadTeamHistory : undefined);
  usePublishBadge(ranked.data, me);
  const story = game ? (
    <>
      {me && ranked.loading && (
        <div className="rank-pending" role="status">
          Loading season…
        </div>
      )}
      <HomeStory
        key={game.id}
        me={me}
        focus={storyPlayer}
        history={ranked.data}
        notify={game === form[0] ? me : undefined}
        choose={(id) => {
          selectMe(players.find((p) => p.steamId === id));
          try {
            sessionStorage.setItem(storyKey, id);
          } catch {
            /* Keep local selection when storage is blocked. */
          }
        }}
        games={[
          game,
          ...(feed.data ?? []).filter(
            (g) => g.id !== game.id && Date.parse(g.finished_at) < Date.parse(game.finished_at),
          ),
        ].map((g) => {
          const { main, opponent } = matchTeams(g);
          return {
            teamScore: main && opponent ? ([main.score, opponent.score] as [number, number]) : undefined,
            id: g.id,
            key: g.data_source + ":" + g.id,
            finishedAt: g.finished_at,
            mode: g.data_source,
            map: g.map_name,
            stats: g.stats,
          };
        })}
      />
    </>
  ) : null;
  return (
    <section id="home" className="home-dashboard" aria-labelledby="home-title">
      <Result
        key={form[0]?.id}
        game={game}
        form={form}
        select={select}
        feed={feed}
        story={story}
        viewer={me?.steamId}
      />
      {me && ranked.error && (
        <p role="status">
          Season rank unavailable. <button onClick={ranked.retry}>Retry rank</button>
        </p>
      )}
      {!game && !feed.loading && me && ranked.data && <RankMoment home viewer={me} data={ranked.data} />}
      {!game && !feed.loading && <Lineup history={[]} />}
      <header className="sr-only">
        <h1 id="home-title">
          {me ? "Welcome back, " : "Welcome to "}
          {me?.name ?? "Nupix"}.
        </h1>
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
