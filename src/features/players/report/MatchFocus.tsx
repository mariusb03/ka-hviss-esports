import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { useSwipe } from "../../../hooks/use-swipe";
import { useState } from "react";
import { portrait, mapPhoto } from "../../../data/stage";
import { players, type Player } from "../../../data/players";
import {
  formatLeetifyRating,
  formatRatingChange,
  formatDate,
  formatGameMode,
  formatMapName,
  formatMetric,
} from "../../../data/match-format";
import { publishedReview } from "../../../replay/published";
import { nextRound } from "../../stories";
import { resultStory, comparison, metrics, type Games, type Metric } from "./form";
import "./MatchFocus.css";

export default function MatchFocus({
  player,
  badge,
  games,
}: {
  player: Player;
  badge?: string | null;
  games: Games;
}) {
  const position = players.findIndex((p) => p.steamId === player.steamId);
  const neighbor = (step: number) => players[(position + step + players.length) % players.length];
  const swipe = useSwipe((step) => {
    location.hash = "#player/" + neighbor(step).steamId;
  });
  const [selected, setSelected] = useState("");
  const [chosen, setMetric] = useState<Metric>();
  const metric = chosen ?? (games[0]?.stats.dpr == null ? "total_kills" : "dpr");
  const recent = games.slice(0, 5);
  const index = Math.max(
    0,
    recent.findIndex((g) => g.id === selected),
  );
  const game = recent[index];
  const photo = portrait(player);
  const max = Math.max(1, ...recent.map((g) => g.stats[metric] ?? 0));
  const trend = game && comparison(games, index, metric);
  const story = game && resultStory(games, index);
  const tip = game && nextRound(game.stats);
  const local = game && publishedReview(game.id);
  const label = metrics[metric];
  return (
    <section className="match-focus" aria-label="Player spotlight">
      <header className="focus-art" {...swipe}>
        <nav className="focus-step" aria-label="Browse players">
          {[-1, 1].map((offset) => {
            const next = neighbor(offset);
            const Icon = offset < 0 ? CaretLeftIcon : CaretRightIcon;
            return (
              <a
                key={offset}
                href={"#player/" + next.steamId}
                aria-label={(offset < 0 ? "Previous player, " : "Next player, ") + next.name}
              >
                <Icon weight="bold" aria-hidden="true" />
              </a>
            );
          })}
        </nav>
        {game && <img className="focus-map" key={game.id} alt="" src={mapPhoto(game.map_name)} />}
        <i aria-hidden="true">{player.number}</i>
        <img
          className="focus-athlete"
          {...photo}
          style={{ ...photo.style, viewTransitionName: "athlete-" + player.steamId }}
          alt=""
        />
        <div>
          <small>NUPIX / {player.number}</small>
          <h1>{player.name}</h1>
          <a href={"https://steamcommunity.com/profiles/" + player.steamId + "/"}>Steam profile ↗</a>
          {badge && <a href={"#hub?tab=arcade&film=" + player.steamId}>★ {badge}</a>}
        </div>
      </header>
      {game && (
        <div className="focus-report">
          <div className="focus-score" key={game.id} data-result={game.result}>
            <div>
              <small>
                {index === 0 ? "Latest match" : "Match recap"} · {formatDate(game.finished_at)}
              </small>
              <h2>
                {formatMapName(game.map_name)} <span>{formatGameMode(game.data_source)}</span>
              </h2>
              <div className="focus-line">
                {story && <b>{story} · </b>}
                {formatMetric(game.stats.total_kills, 0)} K / {formatMetric(game.stats.total_deaths, 0)} D /{" "}
                {formatMetric(game.stats.total_assists, 0)} A
              </div>
              <div className="focus-impact">
                {game.stats.leetify_rating != null && (
                  <span>Leetify {formatLeetifyRating(game.stats.leetify_rating)}</span>
                )}
                {game.data_source === "matchmaking" && game.ratingData?.change != null && (
                  <span>Premier {formatRatingChange(game.ratingData.change)}</span>
                )}
              </div>
            </div>
            {game.result !== "UNKNOWN" ? (
              <strong>
                <small>{game.result}</small>
                {game.playerScore}–{game.opponentScore}
              </strong>
            ) : (
              <small>Score unavailable</small>
            )}
          </div>
          <div className="focus-metrics" role="group" aria-label="Compare a stat">
            {(Object.keys(metrics) as Metric[]).map((key) => (
              <button key={key} aria-pressed={key === metric} onClick={() => setMetric(key)}>
                {metrics[key]}
                <b>{formatMetric(game.stats[key], key === "dpr" ? 1 : 0)}</b>
              </button>
            ))}
          </div>
          <div className="focus-caption" aria-live="polite" aria-atomic="true">
            <b>
              {formatMapName(game.map_name)} · {label}
            </b>{" "}
            {trend ? (
              <>
                {trend.beaten === trend.count && trend.delta > 0 && <em>Beat all {trend.count} · </em>}{" "}
                {trend.delta > 0 ? "+" : ""}
                {trend.delta} vs prior {trend.count} games (avg {formatMetric(trend.mean)})
              </>
            ) : game.stats[metric] == null ? (
              "No data for this match"
            ) : (
              "Need 3 earlier games with this stat"
            )}
          </div>
          <div className="focus-run" role="group" aria-label={label + " by match, newest first"}>
            {recent.map((g, i) => {
              const value = g.stats[metric];
              return (
                <button
                  key={g.id}
                  aria-pressed={i === index}
                  onClick={() => setSelected(g.id)}
                  title={formatDate(g.finished_at)}
                >
                  <b>{formatMetric(value, metric === "dpr" ? 1 : 0)}</b>
                  <span>
                    <i key={metric} style={{ height: ((value ?? 0) / max) * 100 + "%" }} />
                  </span>
                  {formatMapName(g.map_name)}
                  <small data-result={g.result}>
                    {i === 0 ? "Latest" : formatDate(g.finished_at).split(",")[0]} ·{" "}
                    {g.result === "UNKNOWN" ? "—" : g.result[0]}
                  </small>
                </button>
              );
            })}
          </div>
          <footer>
            {tip && (
              <p>
                <b>Next round · </b>
                {tip}
              </p>
            )}
            <a
              href={
                local
                  ? "#review-" + game.id
                  : "https://leetify.com/app/match-details/" + encodeURIComponent(game.id) + "/overview"
              }
            >
              {local ? "Review match →" : "Leetify ↗"}
            </a>
          </footer>
        </div>
      )}
    </section>
  );
}
