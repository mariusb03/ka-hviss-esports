import { useEffect, useMemo, useState } from "react";
import { buildExtraLeaders, formatExtraStat, isAverage, performanceMetrics, teamplayMetrics, utilityMetrics,
  type ExtraMetric, type StatLeader } from "../data/extra-match-stats";
import { mergeStatHistory, type ArchivedStatMatch } from "../data/match-stat-history";
import { filterLeaderboardMatches, leaderboardYears, premierSeasons } from "../data/leaderboard-periods";
import { buildTeamMapRecord } from "../data/team-map-record";
import { players } from "../data/players";
import { publishedReview } from "../replay/published";
import type { ReplayPlayerStats } from "../replay/review";
import TeamMapRecord from "./TeamMapRecord";
import "./Leaderboards.css";

const roster = new Map(players.map(player => [player.steamId, player.name]));
const portraits = new Map(players.map(player => [player.steamId, player.image]));
const groups = [
  { id: "performance", name: "Performance", metrics: performanceMetrics },
  { id: "teamplay", name: "Teamplay", metrics: teamplayMetrics },
  { id: "utility", name: "Aim & utility", metrics: utilityMetrics },
] as const;
const historyFiles = import.meta.glob<ArchivedStatMatch[]>("../data/stat-history/*.json", { import: "default" });
type LeaderboardHistory = {
  matches: ArchivedStatMatch[];
  archived: Set<string>;
  replays: Map<string, ReplayPlayerStats[]>;
  live: boolean;
};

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
  const [history, setHistory] = useState<LeaderboardHistory | null>(null);
  const [error, setError] = useState(false);
  const [request, setRequest] = useState(0);
  const [group, setGroup] = useState<(typeof groups)[number]["id"] | "all" | "maps">("all");
  const [year, setYear] = useState("");
  const [season, setSeason] = useState<number>();
  const filtering = Boolean(year) || season !== undefined;
  const years = useMemo(() => leaderboardYears(history?.matches ?? []), [history]);
  const result = useMemo(() => {
    if (!history) return null;
    const matches = filterLeaderboardMatches(history.matches, year, season);
    const saved = matches.filter(({ key, id, previousIds }) =>
      [key, id, ...(previousIds ?? [])].some(match => history.archived.has(match))).length;
    return { ...buildExtraLeaders(matches, history.replays, roster), saved, maps: buildTeamMapRecord(matches) };
  }, [history, year, season]);

  function clearPeriod() {
    setYear("");
    setSeason(undefined);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function liveHistory() {
      const response = await fetch("/api/matches?scope=leaderboards", {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]),
      });
      if (!response.ok) throw new Error("Match history unavailable");
      const history: ArchivedStatMatch[] = await response.json();
      if (!Array.isArray(history)) throw new Error("Unexpected match history");
      return history;
    }
    async function load() {
      try {
        const [savedFiles, recent] = await Promise.all([
          Promise.allSettled(Object.values(historyFiles).map(read => read())),
          liveHistory().then(history => ({ ok: true, history }), () => ({ ok: false, history: [] })),
        ]);
        if (controller.signal.aborted) return;
        const archive = savedFiles.flatMap(file => file.status === "fulfilled" ? file.value : []);
        if (!archive.length && !recent.ok) throw new Error("No saved or live history");
        const matches = mergeStatHistory(archive, recent.history);
        const stats = new Map<string, ReplayPlayerStats[]>();
        await Promise.allSettled(matches.map(async ({ id, previousIds }) => {
          for (const key of [id, ...(previousIds ?? [])]) {
            const review = await publishedReview(key)?.();
            if (review?.matchStats?.length) {
              stats.set(id, review.matchStats);
              break;
            }
          }
        }));
        if (!controller.signal.aborted) setHistory({
          matches,
          archived: new Set(archive.flatMap(({ id, key, previousIds }) => [key, id, ...(previousIds ?? [])])),
          replays: stats,
          live: recent.ok,
        });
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
        <p>See who leads across Nupix’s match history.</p>
      </div>
      {result && <div className="leaderboard-coverage" aria-live="polite" aria-atomic="true">
        <span><strong>{result.matchCount}</strong> {result.matchCount === 1 ? "team match" : "team matches"}</span>
        <span><strong>{result.saved}</strong> saved in the archive</span>
        <span><strong>{result.replayCount}</strong> with demo stats</span>
      </div>}
    </div>
    {error ? <div className="leaderboard-status">
      <p role="status">Match history is temporarily unavailable.</p>
      <button className="surface-button" type="button" onClick={() => { setError(false); setRequest(value => value + 1); }}>Retry</button>
    </div> : !result || !history ? <p className="leaderboard-status" role="status">Loading leaderboards…</p> : <>
      {!history.live && <p className="leaderboard-status" role="status">Showing saved history while the live feed is unavailable.</p>}
      {history.matches.length > 0 && <div className="leaderboard-periods" role="group" aria-label="Match period">
        <label><span id="leaderboard-year-label">Year</span>
          <select aria-labelledby="leaderboard-year-label" value={year} onChange={event => setYear(event.target.value)}>
            <option value="">All-time</option>
            {years.map(value => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label><span id="leaderboard-season-label">Premier season</span>
          <select aria-labelledby="leaderboard-season-label" value={season ?? ""} onChange={event => setSeason(event.target.value ? Number(event.target.value) : undefined)}>
            <option value="">All seasons and modes</option>
            {premierSeasons.map(value => <option key={value} value={value}>Season {value}</option>)}
          </select>
        </label>
        <button className="surface-button" type="button" disabled={!filtering} onClick={clearPeriod}>Clear filters</button>
      </div>}
      {result.matchCount === 0 ? <p className="leaderboard-status" role="status">
        {filtering ? "No team matches in this period." : "No team matches are available yet."}
      </p> : <>
        <div className="view-tabs leaderboard-groups" role="group" aria-label="Leaderboard stat groups">
          <button type="button" aria-pressed={group === "all"} onClick={() => setGroup("all")}>All stats</button>
          {groups.map(item => <button key={item.id} type="button" aria-pressed={group === item.id}
            onClick={() => setGroup(item.id)}>{item.name}</button>)}
          <button type="button" aria-pressed={group === "maps"} onClick={() => setGroup("maps")}>Maps</button>
        </div>
        {group === "maps" && <TeamMapRecord maps={result.maps} matchCount={result.matchCount} />}
        {groups.filter(item => group === "all" || item.id === group).map(item => <section className="leaderboard-section"
          key={item.id} aria-labelledby={`leaderboard-group-${item.id}`}>
          <h2 id={`leaderboard-group-${item.id}`}>{item.name}</h2>
          <div className="leaderboard-grid">{item.metrics.map(metric =>
            <StatCard key={metric.id} metric={metric} rows={result.rankings.get(metric.id) ?? []} />)}</div>
        </section>)}
        <p className="leaderboards-note">Saved matches keep counting as new ones are added. Averages give each match with a recorded value equal weight.
          Demo cards use analyzed CS2 replays. Team flashed counts flashes of teammates separately from self-flashes.</p>
        <a className="matches__credit" href="https://leetify.com/">Data provided by Leetify</a>
      </>}
    </>}
  </section>;
}
