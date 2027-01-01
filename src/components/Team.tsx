import { publishedReview } from "../replay/published";
import { equippedBadge } from "../features/arcade";
import { usePreference } from "./usePreference";
import competition from "virtual:nupix-replay-competition";
import { performance as form } from "../data/hub";
import { loadTeamHistory } from "../data/team-history";
import { Count } from "./Experience";
import { useRosterOrder } from "./useRosterOrder";
import { orderRoster, orders, type Order } from "./roster-order";
import { mapLabel } from "../data/match-format";
import { mapPhoto, portrait } from "../data/stage";
import { useState } from "react";
import { Deck } from "./Squad";
import { useResource } from "../data/use-resource";
import { loadRatings } from "../data/feeds";
import type { RosterRating } from "../data/premier";
import RatingHistory from "../features/players/ratings/RatingHistory";
import { players, type Player } from "../data/players";
import "./Team.css";

function fixed(value?: number | null, digits = 1) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "—";
}

const outcomes: Record<string, { label: string; letter: string }> = {
  win: { label: "Win", letter: "W" },
  loss: { label: "Loss", letter: "L" },
  tie: { label: "Draw", letter: "D" },
  draw: { label: "Draw", letter: "D" },
};

const integer = new Intl.NumberFormat("en-US");
const leetifyFormat = new Intl.NumberFormat("en-US", {
  signDisplay: "exceptZero",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function RosterRow({
  player,
  stats,
  kast,
  select,
  slot,
  ranking,
}: {
  ranking?: { order: Order; rank: number | null; value: number | null };
  select?: () => void;
  slot: number;
  kast?: string;
  player: Player;
  stats?: RosterRating;
}) {
  const badge = equippedBadge(player.steamId);
  const lastGames = stats?.history.slice(-5).reverse() ?? [];
  const trend = lastGames
    .slice()
    .reverse()
    .map((g) => g.rating);
  const bottom = Math.min(...trend);
  const range = Math.max(...trend) - bottom;
  const [latest, previous] = lastGames;
  const gain = trend.length > 1 ? trend[trend.length - 1] - trend[0] : null;
  const hasReview = latest && !!publishedReview(latest.id);
  const change = latest && previous ? latest.rating - previous.rating : null;
  const premier = stats?.currentRating;
  const leetify = stats?.overview?.recentLeetify;

  return (
    <li className="roster-row" data-order={ranking?.order} data-selected={slot >= 0} data-number={player.number}>
      <div className="roster-row__identity">
        {ranking && (
          <div className="athlete-scene" aria-hidden="true">
            {latest?.mapName && <img alt="" loading="lazy" src={mapPhoto(latest.mapName)} />}
            <i />
            <i />
            <i />
          </div>
        )}
        <span className="kit-light" aria-hidden="true" />
        <a tabIndex={select ? -1 : undefined} className="roster-row__player" href={`#player/${player.steamId}`}>
          <img
            {...portrait(player)}
            style={{ ...portrait(player).style, viewTransitionName: "athlete-" + player.steamId }}
            alt=""
            width="56"
            height="56"
          />
          <span>
            <strong>{player.name}</strong>
            <span>
              View report <span aria-hidden="true">→</span>
            </span>
          </span>
        </a>
      </div>
      {ranking && ranking.order !== "number" && (
        <div className="roster-place" key={ranking.order} data-first={ranking.rank === 1}>
          <b>{ranking.rank ? "#" + ranking.rank : "—"}</b>
          <span>{orders[ranking.order]}</span>
          <strong>
            {ranking.value === null
              ? "—"
              : ranking.order === "premier"
                ? integer.format(ranking.value)
                : ranking.order === "recentLeetify"
                  ? leetifyFormat.format(ranking.value * 100)
                  : fixed(ranking.value)}
          </strong>
        </div>
      )}
      {badge && <span className="player-pin">★ {badge}</span>}
      {select && (
        <button
          className="select-player"
          aria-pressed={slot >= 0}
          aria-label={"Select " + player.name}
          onClick={select}
        >
          {slot >= 0 ? "✓ " + (slot + 1) : "+"}
        </button>
      )}
      <dl className="roster-row__metrics">
        <div>
          <dt>Premier rating</dt>
          <dd>{premier && premier > 0 ? integer.format(premier) : "—"}</dd>
        </div>
        <div>
          <dt>Change</dt>
          <dd className={change ? (change > 0 ? "roster-up" : "roster-down") : undefined}>
            {change === null ? (
              "—"
            ) : (
              <>
                {change > 0 ? "+" : ""}
                <Count value={change} />
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Recent Leetify</dt>
          <dd>
            {typeof leetify === "number" && Number.isFinite(leetify) ? leetifyFormat.format(leetify * 100) : "—"}
          </dd>
        </div>
        <div>
          <dt>Aim</dt>
          <dd>{fixed(stats?.overview?.aim)}</dd>
        </div>
        <div>
          <dt>Utility</dt>
          <dd>{fixed(stats?.overview?.utility)}</dd>
        </div>
        <div>
          <dt>{lastGames.length === 1 ? "Last result" : "Last " + (lastGames.length || 5) + " results"}</dt>
          {ranking && gain !== null && (
            <dd className="form-gain" data-up={gain >= 0}>
              <span>
                {gain > 0 ? "+" : ""}
                {integer.format(gain)}
              </span>{" "}
              first to last
            </dd>
          )}
          {trend.length > 1 && (
            <dd className="rating-trace">
              <svg viewBox="0 0 120 26" role="img" aria-label={"Premier, oldest first: " + trend.join(", ")}>
                <polyline
                  pathLength="1"
                  points={trend
                    .map((n, i) =>
                      [2 + (116 * i) / (trend.length - 1), range ? 23 - (20 * (n - bottom)) / range : 13].join(
                        ",",
                      ),
                    )
                    .join(" ")}
                />
                <circle
                  cx="118"
                  cy={range ? 23 - (20 * (trend[trend.length - 1] - bottom)) / range : 13}
                  r="2.4"
                  fill="currentColor"
                />
              </svg>
            </dd>
          )}
          <dd>
            {lastGames.length ? (
              <ul className="roster-form" aria-label="Newest result first">
                {lastGames.map((game) => {
                  const result = outcomes[game.outcome];
                  return (
                    <li
                      key={game.id}
                      className={result ? `roster-form--${result.letter.toLowerCase()}` : undefined}
                    >
                      <span className="sr-only">{result?.label ?? "Unknown result"}</span>
                      <span aria-hidden="true">{result?.letter ?? "?"}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              "—"
            )}
          </dd>
        </div>
        {kast && (
          <div className="dense-kast">
            <dt>Demo KAST</dt>
            <dd>{kast}</dd>
          </div>
        )}
      </dl>
      {ranking && latest?.id && !select && (
        <a
          className="last-map"
          href={
            hasReview
              ? "#review-" + latest.id
              : "https://leetify.com/app/match-details/" + encodeURIComponent(latest.id) + "/overview"
          }
          aria-label={
            "Latest Premier match for " +
            player.name +
            " on " +
            mapLabel(latest.mapName) +
            (hasReview ? "" : " on Leetify")
          }
        >
          <img loading="lazy" alt="" src={mapPhoto(latest.mapName)} />
          <span>
            Latest · {mapLabel(latest.mapName)}
            {!hasReview && " · Leetify"}
          </span>
          <b aria-hidden="true">↗</b>
        </a>
      )}
    </li>
  );
}

function RosterList() {
  const { data: history } = useResource(loadTeamHistory);
  function kast(id: string) {
    const samples = form(history && !history.incomplete ? history.matches : [], id, competition).demos.flatMap(
      (d) => d.kast ?? [],
    );
    const n = samples.reduce((n, k) => n + k.rounds, 0);
    return n ? Math.round((samples.reduce((n, k) => n + k.credited, 0) * 100) / n) + "% · " + n + " rounds" : "—";
  }
  const { data: stats = [], loading, error, retry } = useResource(loadRatings);
  const [pair, pick] = usePreference<string[]>(
    "nupix:comparison",
    [],
    (v): v is string[] =>
      Array.isArray(v) &&
      v.length <= 2 &&
      new Set(v).size === v.length &&
      v.every((id) => players.some((p) => p.steamId === id)),
  );
  const [comparing, compare] = useState(pair.length > 0);
  function toggle(id: string) {
    pick(pair.includes(id) ? pair.filter((p) => p !== id) : [...pair.slice(0, 1), id]);
  }
  const modes = ["Squad", "Stats", "Compact", "Cards"] as const;
  const [mode, setMode] = useState<(typeof modes)[number]>("Squad");
  const dense = mode === "Compact",
    full = mode === "Stats",
    cards = mode === "Cards";
  const { order, sort, list } = useRosterOrder();
  const squad = mode === "Squad";
  const ordered = orderRoster(stats, squad ? order : "number");
  return (
    <>
      {loading && (
        <p className="sr-only" role="status">
          Loading roster stats…
        </p>
      )}
      {error && (
        <div className="roster-status">
          <p role="status">Roster stats are temporarily unavailable.</p>
          <button className="surface-button" type="button" onClick={retry}>
            Retry stats
          </button>
        </div>
      )}
      <div className="roster-tools">
        <div className="view-tabs">
          {modes.slice(0, 2).map((label) => (
            <button key={label} aria-pressed={mode === label} onClick={() => setMode(label)}>
              {label}
            </button>
          ))}
          <button
            aria-pressed={comparing}
            onClick={() => {
              if (cards) setMode("Squad");
              if (comparing) pick([]);
              compare(!comparing);
            }}
          >
            {comparing ? "Cancel" : "Compare"}
          </button>
          <details className="roster-layout">
            <summary>More</summary>
            <div>
              {modes.slice(2).map((label) => (
                <button
                  key={label}
                  aria-pressed={mode === label}
                  onClick={() => {
                    setMode(label);
                    if (label === "Cards") compare(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
        </div>
        {squad && (
          <div className="rank-switch" role="group" aria-label="Order squad by">
            <strong>Order by</strong>
            {(Object.keys(orders) as Order[]).map((key) => (
              <button key={key} onClick={() => sort(key)} aria-pressed={order === key}>
                {orders[key]}
              </button>
            ))}
            <span aria-live="polite">
              {order === "number"
                ? "Squad numbers"
                : order === "recentLeetify"
                  ? "Last 5 Premier matches"
                  : order === "premier"
                    ? "Highest rating first"
                    : "Leetify profile · highest first"}
            </span>
          </div>
        )}
      </div>
      {comparing && (
        <div className="pair-dock" aria-label="Selected players" role="group">
          {[0, 1].map((i) => {
            const person = players.find((p) => p.steamId === pair[i]);
            return person ? (
              <button
                key={person.steamId}
                onClick={() => toggle(person.steamId)}
                aria-label={"Remove " + person.name}
              >
                <img {...portrait(person)} alt="" />
                {person.name} ×
              </button>
            ) : (
              <span key={i}>Pick {i + 1}</span>
            );
          })}
          {pair.length === 2 && (
            <>
              <button onClick={() => pick([...pair].reverse())} aria-label="Swap players">
                ⇄
              </button>
              <a href={"#compare/" + pair.join("/")}>Compare →</a>
            </>
          )}
        </div>
      )}
      {cards ? (
        <>
          <Deck stats={stats} />
          <p>Roles compare profile aim and utility. Lines show up to ten Premier ratings.</p>
        </>
      ) : (
        <ul
          ref={list}
          className={"roster-list" + (dense ? " dense" : full ? " full" : "")}
          aria-label="Roster player summaries"
        >
          {ordered.map(({ player, data, rank, value }) => (
            <RosterRow
              ranking={squad ? { order, rank, value } : undefined}
              select={comparing ? () => toggle(player.steamId) : undefined}
              slot={comparing ? pair.indexOf(player.steamId) : -1}
              kast={dense ? kast(player.steamId) : undefined}
              key={player.steamId}
              player={player}
              stats={data}
            />
          ))}
        </ul>
      )}
      {!cards && (full || dense) && (
        <p className="roster-note">
          Recent Leetify and results use up to five rated Premier matches, newest result first. Aim and utility
          come from the player’s Leetify profile.
        </p>
      )}
    </>
  );
}

export default function Team({ ratings = false }: { ratings?: boolean }) {
  return (
    <section className="team" id="teams" aria-labelledby="roster-title">
      <div className="team__header">
        <div>
          <h1 id="roster-title">Nupix roster</h1>
          <p className="nupix-muted">{players.length} Counter-Strike 2 players</p>
        </div>
        <nav className="view-tabs" aria-label="Roster views">
          <a href="#teams" aria-current={!ratings ? "page" : undefined}>
            Players
          </a>
          <a href="#ratings" aria-current={ratings ? "page" : undefined}>
            Premier history
          </a>
          {ratings && <a href="#compare">Compare players</a>}
          <a href="#leaderboards">Leaderboards</a>
        </nav>
      </div>
      {ratings ? <RatingHistory /> : <RosterList />}
    </section>
  );
}
