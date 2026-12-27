import competition from "virtual:nupix-replay-competition";
import { performance as form } from "../data/hub";
import { loadTeamHistory } from "../data/team-history";
import { Count } from "./Experience";
import { portrait } from "../data/stage";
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

function RosterRow({ player, stats, kast }: { kast?: string; player: Player; stats?: RosterRating }) {
  const lastGames = stats?.history.slice(-5).reverse() ?? [];
  const [latest, previous] = lastGames;
  const change = latest && previous ? latest.rating - previous.rating : null;
  const premier = stats?.currentRating;
  const leetify = stats?.overview?.recentLeetify;

  return (
    <li className="roster-row">
      <div className="roster-row__identity">
        <a className="roster-row__player" href={`#player/${player.steamId}`}>
          <img {...portrait(player)} alt="" width="56" height="56" />
          <span>
            <strong>{player.name}</strong>
            <span>
              View report <span aria-hidden="true">→</span>
            </span>
          </span>
        </a>
        <a
          className="roster-compare-link"
          href={`#compare/${player.steamId}`}
          aria-label={`Compare ${player.name}`}
        >
          Compare
        </a>
      </div>
      <dl className="roster-row__metrics">
        <div>
          <dt>Premier rating</dt>
          <dd>{premier && premier > 0 ? integer.format(premier) : "—"}</dd>
        </div>
        <div>
          <dt>Last rating change</dt>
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
          <dt>Profile aim</dt>
          <dd>{fixed(stats?.overview?.aim)}</dd>
        </div>
        <div>
          <dt>Profile utility</dt>
          <dd>{fixed(stats?.overview?.utility)}</dd>
        </div>
        <div>
          <dt>Last 5 results</dt>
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
  const [dense, compact] = useState(false),
    [pair, pick] = useState<string[]>([]);
  const [cards, showCards] = useState(false);
  const byPlayer = new Map(stats.map((item) => [item.steamId, item]));
  return (
    <>
      {loading && (
        <p className="roster-status" role="status">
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
          <button aria-pressed={!cards} onClick={() => showCards(false)}>
            Stats
          </button>
          <button aria-pressed={cards} onClick={() => showCards(true)}>
            Player cards
          </button>
        </div>
        <details className="pair-picker">
          <summary>Choose two players to compare · {pair.length}/2</summary>
          <div className="pills">
            {players.map((p) => (
              <button
                key={p.steamId}
                aria-pressed={pair.includes(p.steamId)}
                disabled={pair.length === 2 && !pair.includes(p.steamId)}
                onClick={() =>
                  pick(pair.includes(p.steamId) ? pair.filter((id) => id !== p.steamId) : [...pair, p.steamId])
                }
              >
                {p.name}
              </button>
            ))}
            {pair.length === 2 && <a href={"#compare/" + pair.join("/")}>Compare pair →</a>}
          </div>
        </details>
        {!cards && (
          <button className="surface-button" aria-pressed={dense} onClick={() => compact(!dense)}>
            Compact roster
          </button>
        )}
      </div>
      {cards ? (
        <>
          <Deck stats={stats} />
          <p>Roles compare profile aim and utility. Lines show up to ten Premier ratings.</p>
        </>
      ) : (
        <ul className={"roster-list" + (dense ? " dense" : "")} aria-label="Roster player summaries">
          {players.map((player) => (
            <RosterRow
              kast={dense ? kast(player.steamId) : undefined}
              key={player.steamId}
              player={player}
              stats={byPlayer.get(player.steamId)}
            />
          ))}
        </ul>
      )}
      <p className="roster-note">
        Recent Leetify and results use up to five rated Premier matches, newest result first. Aim and utility come
        from the player’s Leetify profile.
      </p>
      <figure className="roster-team-photo">
        <img
          src="/players/nupix-team.webp"
          srcSet="/players/nupix-team-small.webp 800w, /players/nupix-team.webp 1600w"
          sizes="(max-width: 900px) 100vw, 85vw"
          width="1600"
          height="900"
          loading="lazy"
          decoding="async"
          alt="The eight Nupix players lined up in their jerseys."
        />
        <figcaption>
          <blockquote cite="https://www.gutenberg.org/files/132/132-h/132-h.htm">
            <p>“He will win whose army is animated by the same spirit throughout all its ranks.”</p>
          </blockquote>
          <p>
            Sun Tzu, <cite>The Art of War</cite>
          </p>
        </figcaption>
      </figure>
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
          <a href="#compare">Compare players</a>
          <a href="#leaderboards">Leaderboards</a>
        </nav>
      </div>
      {ratings ? <RatingHistory /> : <RosterList />}
    </section>
  );
}
