import { useEffect, useState } from "react";
import { buildExtraLeaders, formatExtraStat, isAverage, teamplayMetrics, utilityMetrics,
  type ExtraMetric, type ExtraStatMatch, type StatLeader } from "../data/extra-match-stats";
import { players } from "../data/players";
import { publishedReview } from "../replay/published";
import type { ReplayPlayerStats } from "../replay/review";
import "./Leaderboards.css";

const roster = new Map(players.map(player => [player.steamId, player.name]));
const portraits = new Map(players.map(player => [player.steamId, player.image]));
const groups = [
  { id: "teamplay", name: "Teamplay", metrics: teamplayMetrics },
  { id: "utility", name: "Aim & utility", metrics: utilityMetrics },
] as const;
function Rankings({ rows, metric }: { rows: StatLeader[]; metric: ExtraMetric }) {
  return <ol className="leaderboard-positions" aria-label={`${metric.label} ranking`}>
    {rows.map(row => <li key={row.id} className={row.rank === 1 && row.value > 0 ? "leaderboard-position--first" : undefined}>
      <span className="leaderboard-place"><span className="sr-only">Rank </span>{row.rank}</span>
      <img src={portraits.get(row.id)} alt="" width="32" height="32" loading="lazy" />
      <div className="leaderboard-player">
        <a href={`#player/${row.id}`}>{row.name}</a>
        <small>{row.matches} {row.matches === 1 ? "match" : "matches"}</small>
      </div>
      <strong>{formatExtraStat(row.value, metric.unit)}</strong>
    </li>)}
  </ol>;
}

function StatCard({ metric, rows }: { metric: ExtraMetric; rows: StatLeader[] }) {
  const measure = metric.order === "asc" ? "Fastest average" : isAverage(metric) ? "Match average" : "Total";
  return <article className={`leaderboard-card leaderboard-card--${metric.source}`} aria-labelledby={`leaderboard-${metric.id}`}>
    <header>
      <h3 id={`leaderboard-${metric.id}`}>{metric.label}</h3>
      <p>{measure} · {metric.source === "demo" ? "CS2 demos" : "Leetify"}</p>
    </header>
    {rows.length ? <>
      <Rankings rows={rows.slice(0, 3)} metric={metric} />
      {rows.length > 3 && <details className="leaderboard-more">
        <summary>Full leaderboard <span>({rows.length})</span></summary>
        <Rankings rows={rows.slice(3)} metric={metric} />
      </details>}
    </> : <p className="leaderboard-card__empty">No recorded values yet.</p>}
  </article>;
}

export default function Leaderboards() {
  const [result, setResult] = useState<ReturnType<typeof buildExtraLeaders> | null>(null);
  const [error, setError] = useState(false);
  const [request, setRequest] = useState(0);
  const [group, setGroup] = useState<"all" | "teamplay" | "utility">("all");
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/matches?scope=leaderboards", { signal: controller.signal });
        if (!response.ok) throw new Error("Match history unavailable");
        const matches: ExtraStatMatch[] = await response.json();
        if (!Array.isArray(matches)) throw new Error("Unexpected match history");
        const stats = new Map<string, ReplayPlayerStats[]>();
        await Promise.allSettled(matches.map(async ({ id }) => {
          const review = await publishedReview(id)?.();
          if (review?.matchStats?.length) stats.set(id, review.matchStats);
        }));
        if (!controller.signal.aborted) setResult(buildExtraLeaders(matches, stats, roster));
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    load();
    return () => controller.abort();
  }, [request]);

  return <section className="leaderboards-page" aria-labelledby="leaderboards-title">
    <div className="leaderboards-header">
      <div>
        <h1 id="leaderboards-title">Leaderboards</h1>
        <p>Who did the most across your available team matches?</p>
      </div>
      {result && <div className="leaderboard-coverage">
        <span><strong>{result.matchCount}</strong> {result.matchCount === 1 ? "team match" : "team matches"}</span>
        <span><strong>{result.replayCount}</strong> with demo stats</span>
      </div>}
    </div>
    {error ? <div className="leaderboard-status">
      <p role="status">Match history is temporarily unavailable.</p>
      <button className="surface-button" type="button" onClick={() => { setError(false); setRequest(value => value + 1); }}>Retry</button>
    </div> : !result ? <p className="leaderboard-status" role="status">Loading leaderboards…</p> : result.matchCount === 0 ?
      <p className="leaderboard-status" role="status">No team matches are available yet.</p> : <>
        <div className="view-tabs leaderboard-groups" role="group" aria-label="Leaderboard stat groups">
          <button type="button" aria-pressed={group === "all"} onClick={() => setGroup("all")}>All stats</button>
          {groups.map(item => <button key={item.id} type="button" aria-pressed={group === item.id}
            onClick={() => setGroup(item.id)}>{item.name}</button>)}
        </div>
        {groups.filter(item => group === "all" || item.id === group).map(item => <section className="leaderboard-section"
          key={item.id} aria-labelledby={`leaderboard-group-${item.id}`}>
          <h2 id={`leaderboard-group-${item.id}`}>{item.name}</h2>
          <div className="leaderboard-grid">{item.metrics.map(metric =>
            <StatCard key={metric.id} metric={metric} rows={result.rankings.get(metric.id) ?? []} />)}</div>
        </section>)}
        <p className="leaderboards-note">Totals add up recorded values. Averages give each match with a recorded value equal weight.
          Demo cards use analyzed CS2 replays. Team flashed counts flashes of teammates separately from self-flashes.</p>
        <a className="matches__credit" href="https://leetify.com/">Data provided by Leetify</a>
      </>}
  </section>;
}
