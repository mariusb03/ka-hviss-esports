import { useEffect, useState } from "react";
import RatingHistory from "./RatingHistory";
import { players, type Player } from "../data/players";
import "./Team.css";

type RosterRating = {
  steamId: string;
  currentRating: number | null;
  history: { id: string; rating: number; outcome: string }[];
  overview?: { aim: number | null; utility: number | null; recentLeetify: number | null };
};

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
const changeFormat = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
const leetifyFormat = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", minimumFractionDigits: 1, maximumFractionDigits: 1 });

function RosterRow({ player, stats }: { player: Player; stats?: RosterRating }) {
  const lastGames = stats?.history.slice(-5).reverse() ?? [];
  const [latest, previous] = lastGames;
  const change = latest && previous ? latest.rating - previous.rating : null;
  const premier = stats?.currentRating;
  const leetify = stats?.overview?.recentLeetify;

  return <li className="roster-row">
    <div className="roster-row__identity">
      <a className="roster-row__player" href={`#player/${player.steamId}`}>
        <img src={player.image} alt="" width="56" height="56" />
        <span><strong>{player.name}</strong><span>View report <span aria-hidden="true">→</span></span></span>
      </a>
      <a className="roster-compare-link" href={`#compare/${player.steamId}`} aria-label={`Compare ${player.name}`}>Compare</a>
    </div>
    <dl className="roster-row__metrics">
      <div><dt>Premier rating</dt><dd>{premier && premier > 0 ? integer.format(premier) : "—"}</dd></div>
      <div><dt>Last rating change</dt><dd className={change ? (change > 0 ? "roster-up" : "roster-down") : undefined}>
        {change === null ? "—" : changeFormat.format(change)}
      </dd></div>
      <div><dt>Recent Leetify</dt><dd>{typeof leetify === "number" && Number.isFinite(leetify) ? leetifyFormat.format(leetify * 100) : "—"}</dd></div>
      <div><dt>Profile aim</dt><dd>{fixed(stats?.overview?.aim)}</dd></div>
      <div><dt>Profile utility</dt><dd>{fixed(stats?.overview?.utility)}</dd></div>
      <div><dt>Last 5 results</dt><dd>{lastGames.length ? <ul className="roster-form" aria-label="Newest result first">
        {lastGames.map(game => {
          const result = outcomes[game.outcome];
          return <li key={game.id} className={result ? `roster-form--${result.letter.toLowerCase()}` : undefined}>
            <span className="sr-only">{result?.label ?? "Unknown result"}</span><span aria-hidden="true">{result?.letter ?? "?"}</span>
          </li>;
        })}
      </ul> : "—"}</dd></div>
    </dl>
  </li>;
}

function RosterList() {
  const [stats, setStats] = useState<RosterRating[]>([]);
  const [request, setRequest] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    async function loadRoster() {
      try {
        const response = await fetch("/api/ratings", { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load roster ratings");
        const data = await response.json() as { players: RosterRating[] };
        if (!Array.isArray(data.players) || !data.players.length) throw new Error("Roster ratings unavailable");
        if (!controller.signal.aborted) {
          setStats(data.players);
          setStatus("ready");
        }
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }
    loadRoster();
    return () => controller.abort();
  }, [request]);

  const byPlayer = new Map(stats.map(item => [item.steamId, item]));
  return <>
    {status === "loading" && <p className="roster-status" role="status">Loading roster stats…</p>}
    {status === "error" && <div className="roster-status">
      <p role="status">Roster stats are temporarily unavailable.</p>
      <button className="surface-button" type="button" onClick={() => {
        setStatus("loading");
        setRequest(value => value + 1);
      }}>Retry stats</button>
    </div>}
    <ul className="roster-list" aria-label="Roster player summaries">
      {players.map(player => <RosterRow key={player.steamId} player={player} stats={byPlayer.get(player.steamId)} />)}
    </ul>
    <p className="roster-note">Recent Leetify and results use up to five rated Premier matches, newest result first. Aim and utility come from the player’s Leetify profile.</p>
  </>;
}

export default function Team({ ratings = false }: { ratings?: boolean }) {
  return <section className="team" id="teams" aria-labelledby="roster-title">
    <div className="team__header">
      <div>
        <h1 id="roster-title">Nupix roster</h1>
        <p className="nupix-muted">{players.length} Counter-Strike 2 players</p>
      </div>
      <nav className="view-tabs" aria-label="Roster views">
        <a href="#teams" aria-current={!ratings ? "page" : undefined}>Players</a>
        <a href="#ratings" aria-current={ratings ? "page" : undefined}>Premier history</a>
        <a href="#compare">Compare players</a>
      </nav>
    </div>
    {ratings ? <RatingHistory /> : <RosterList />}
  </section>;
}
