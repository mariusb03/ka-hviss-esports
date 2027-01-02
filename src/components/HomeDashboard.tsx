import { useSwipe } from "../hooks/use-swipe";
import { sessionLink } from "../data/sessions";
import { RankMoment, usePublishBadge } from "../features/ranked";
import { loadTeamHistory } from "../data/team-history";
import { useResource } from "../data/use-resource";
import { identity } from "../data/identity";
import { FinalScore } from "./ResultScene";
import { MatchFeedStrip, Radar, Lineup, Results, Moment } from "../features/home";
import { weekOf } from "../data/edition";
import { RecapButton } from "../features/arcade";
import { HomeStory } from "../features/stories";

import { useEffect, useState, type CSSProperties } from "react";

import { Count } from "./Experience";
import { mapPhoto, portrait } from "../data/stage";

import archive from "virtual:nupix-dashboard-archive";
import { recentForm } from "../data/dashboard";
import type { MatchFeed } from "../data/feeds";
import { formatDate, mapLabel } from "../data/match-format";
import { players } from "../data/players";
import { matchTeams, matchSummary, type TeamMatch } from "../data/team-match";

import "../features/home/overdrive.css";
import "../features/home/compact.css";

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
  const [paused, pause] = useState(false);
  const [intro, play] = useState(0);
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
  const participants = game.stats.filter((line) => players.some((p) => p.steamId === line.steam64_id));
  const highest = (stat: "dpr" | "leetify_rating") => {
    const values = participants.flatMap((p) => (p[stat] != null ? [p[stat]] : []));
    return values.length > 1 ? Math.max(...values) : undefined;
  };
  const leaders = squad.map(({ player: p, line }, i) => {
    const badge =
      line.dpr != null && line.dpr > 0 && line.dpr === highest("dpr")
        ? "✦  TOP DAMAGE"
        : line.leetify_rating != null && line.leetify_rating === highest("leetify_rating")
          ? "★  BEST RATING"
          : "";
    return { p, line, badge, side: i ? " od-right" : "" };
  });
  return (
    <div className="od-page" data-paused={paused}>
      <section
        className="od-hero match-cover"
        {...swipe}
        data-outcome={outcome}
        data-fresh={fresh && latest === game}
        style={{ "--scene": "url(" + mapPhoto(game.map_name) + ")" } as CSSProperties}
      >
        <div className="od-bg" />
        <div className="od-veil" />
        <div className="od-grid" />
        <div
          className="od-arena"
          onPointerMove={(e) => {
            if (
              e.pointerType !== "mouse" ||
              paused ||
              matchMedia("(prefers-reduced-motion: reduce)").matches ||
              document.documentElement.dataset.reduce === "true"
            )
              return;
            const r = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty("--mx", String(((e.clientX - r.left) * 2) / r.width - 1));
            e.currentTarget.style.setProperty("--my", String(((e.clientY - r.top) * 2) / r.height - 1));
          }}
        >
          <div key={game.id + intro} className="od-stage">
            <div className="od-sun" />
            <div className="od-ring" />
            <div className="od-burst" />
            <div aria-hidden="true" className="od-stars arena-lights">
              {Array.from({ length: 60 }, (_, i) => (
                <i
                  key={i}
                  style={{
                    left: ((i * 37) % 100) + "%",
                    top: ((i * 63) % 97) + "%",
                    animationDelay: -i * 0.32 + "s",
                    animationDuration: 3 + (i % 6) + "s",
                  }}
                />
              ))}
            </div>
            {leaders.map(({ p }, i) => (
              <div key={p.steamId} className={"od-man" + (i ? " od-two" : leaders.length === 1 ? " od-solo" : "")}>
                <img className="od-photo" {...portrait(p)} alt="" />
              </div>
            ))}
            <div className="od-dust" />
            {leaders.length === 2 && (
              <svg aria-hidden="true" className="od-bolt" viewBox="0 0 210 526">
                <polygon fill="#ffde74" points="168,0 199,0 88,227 149,196 6,526 77,254 39,276" />
                <path d="M183 0L64 250 112 224 6 526" stroke="#fff" strokeWidth="7" fill="none" />
              </svg>
            )}
            <a className="od-copy cover-score" href={"#review-" + game.id}>
              <small>
                <span className="od-gold">◆</span>&emsp;{latest === game ? "Latest match" : "Selected match"}&emsp;
                /&emsp; {game.data_source === "matchmaking" ? "Premier" : game.data_source}
              </small>
              <h2 data-long={mapLabel(game.map_name).length > 6}>{mapLabel(game.map_name)}</h2>
              <div className="od-score">
                <FinalScore score={score} />
              </div>
              <p>
                <span className="od-result">{outcome}</span>&emsp; /&emsp; {formatDate(game.finished_at, "en-GB")}
              </p>
              <span className="od-btn">Review match&emsp; ↗</span>
            </a>
            {leaders.map(({ p, line, badge, side }) => (
              <a
                key={p.steamId}
                className={"od-tag" + side + (leaders.length === 1 ? " od-solo" : "")}
                data-badge={badge || undefined}
                aria-label={
                  p.name +
                  " · " +
                  (line.total_kills ?? "—") +
                  " kills · " +
                  (line.total_deaths ?? "—") +
                  " deaths" +
                  (line.dpr != null ? " · " + Math.round(line.dpr) + " ADR" : "") +
                  (badge ? " · " + badge : "") +
                  " · Match stats"
                }
                href={"#review-" + game.id + "/stats?player=" + p.steamId}
              >
                <span className="od-name">{p.name}</span>
                <div>
                  {line.total_kills ?? "—"} K&emsp;{line.total_deaths ?? "—"} D
                  {line.dpr != null ? "\u3000" + Math.round(line.dpr) + " ADR" : ""}
                </div>
              </a>
            ))}
          </div>
          <Results form={form} selected={game.id} select={select} />
          <div className="od-tools">
            <button
              aria-label="Replay intro"
              onClick={() => {
                pause(false);
                play((v) => v + 1);
              }}
            >
              ↻&emsp;Replay intro
            </button>
            <button onClick={() => pause(!paused)}>{paused ? "▶ Resume FX" : "Ⅱ Pause FX"}</button>
          </div>
        </div>
      </section>
      <p className="sr-only" role="status">
        {mapLabel(game.map_name)} · {score} · {outcome} · {formatDate(game.finished_at)}
      </p>
      <MatchFeedStrip game={game} form={form} />
      <div className="od-wrap">
        <Lineup game={game} history={history} />
        <div className="od-features">
          <Moment key={game.id} id={game.id} />
          {story}
        </div>
        <div id="match-actions" className="od-actions arc-strip" popover="auto">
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
      </div>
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
      {!game && !feed.loading && (
        <div className="od-wrap">
          <Lineup history={[]} />
        </div>
      )}
      <header className="sr-only">
        <h1 id="home-title">
          {me ? "Welcome back, " : "Welcome to "}
          {me?.name ?? "Nupix"}.
        </h1>
      </header>
      <div className="od-footer">
        <a className="nupix-brand" href="#home">
          <img src="/nupix-icon.webp" width="40" height="40" alt="" />
          Nupix
        </a>
        <button popoverTarget="home-directory">Match archive ↗</button>
        <a href="#hub?tab=builder">Squad builder ↗</a>
        <a href="#map-prep">Map veto ↗</a>
        <a className="od-end" href="#hub?tab=ranked">
          Ranked seasons&emsp;↗
        </a>
      </div>
      <nav popover="auto" id="home-directory" className="od-actions" aria-label="Explore Nupix">
        {shortcuts.map(([title, label, count, href]) => (
          <a key={title} href={href}>
            <h2>{title}</h2>
            <span>
              {count !== null && <Count value={count} />} {label} ↗
            </span>
          </a>
        ))}
      </nav>
      {game && <Radar />}
    </section>
  );
}
