import { useEffect, useState, type ReactNode } from "react";
import { publishedReview } from "../replay/published";
import type { ReplayPlayerStats } from "../replay/review";
import "./MoreMatchStats.css";

export type ExtraStatLine = {
  steam64_id: string;
  name: string;
  initial_team_number: number;
  total_hs_kills?: number | null;
  flashbang_hit_friend?: number | null;
  flashbang_hit_foe?: number | null;
  flash_assist?: number | null;
  trade_kills_succeed?: number | null;
  traded_deaths_succeed?: number | null;
  he_thrown?: number | null;
  smoke_thrown?: number | null;
  molotov_thrown?: number | null;
  flashbang_thrown?: number | null;
  utility_on_death_avg?: number | null;
  spray_accuracy?: number | null;
  reaction_time?: number | null;
  mvps?: number | null;
};
type Row = { key: string; name: string; feed?: ExtraStatLine; replay?: ReplayPlayerStats };
type Column = { label: string; value: (row: Row) => ReactNode };

function number(value?: number | null, digits = 0, suffix = "", scale = 1) {
  return typeof value === "number" && Number.isFinite(value) ? (value * scale).toFixed(digits) + suffix : "—";
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

const replayColumns: Column[] = [
  { label: "Team kills", value: ({ replay }) => number(replay?.teamKills) },
  { label: "Team flashed", value: ({ feed, replay }) => number(replay?.teamFlashes ?? feed?.flashbang_hit_friend) },
  { label: "Friendly HP damage", value: ({ replay }) => number(replay?.teamDamage) },
  { label: "Self-flashes", value: ({ replay }) => number(replay?.selfFlashes) },
  { label: "Fall deaths", value: ({ replay }) => number(replay?.fallDeaths) },
  { label: "Self-eliminations", value: ({ replay }) => number(replay?.selfEliminations) },
];
const teamplayColumns: Column[] = [
  ...replayColumns,
  { label: "Trade kills", value: ({ feed }) => number(feed?.trade_kills_succeed) },
  { label: "Deaths traded", value: ({ feed }) => number(feed?.traded_deaths_succeed) },
  { label: "Flash assists", value: ({ feed }) => number(feed?.flash_assist) },
];
const utilityColumns: Column[] = [
  { label: "Enemies flashed", value: ({ feed }) => number(feed?.flashbang_hit_foe) },
  { label: "Flashes thrown", value: ({ feed }) => number(feed?.flashbang_thrown) },
  { label: "Smokes thrown", value: ({ feed }) => number(feed?.smoke_thrown) },
  { label: "HEs thrown", value: ({ feed }) => number(feed?.he_thrown) },
  { label: "Fire grenades", value: ({ feed }) => number(feed?.molotov_thrown) },
  { label: "Unused utility / death", value: ({ feed }) => {
    const value = feed?.utility_on_death_avg;
    return typeof value === "number" && Number.isFinite(value) ? money.format(value) : "—";
  } },
  { label: "Headshot kills", value: ({ feed }) => number(feed?.total_hs_kills) },
  { label: "Spray accuracy", value: ({ feed }) => number(feed?.spray_accuracy, 1, "%", 100) },
  { label: "Time to damage", value: ({ feed }) => number(feed?.reaction_time, 0, " ms", 1000) },
  { label: "MVPs", value: ({ feed }) => number(feed?.mvps) },
];

const normalized = (name: string) => name.normalize("NFKC").trim().toLowerCase();

function lookupReplayRow(player: ExtraStatLine, stats?: ReplayPlayerStats[]) {
  const side = player.initial_team_number === 2 ? "T" : player.initial_team_number === 3 ? "CT" : undefined;
  const teammates = stats?.filter(row => normalized(row.name) === normalized(player.name) && (!side || row.initialSide === side)) ?? [];
  return teammates.length === 1 ? teammates[0] : undefined;
}

function ExtraStatsTable({ label, columns, rows }: { label: string; columns: Column[]; rows: Row[] }) {
  return <div className="scoreboard-scroll more-stats__scroll" tabIndex={0} role="region" aria-label={label}>
    <table className="scoreboard more-stats__table">
      <caption className="sr-only">{label}</caption>
      <thead><tr><th scope="col">Player</th>{columns.map(column => <th key={column.label} scope="col">{column.label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.key}>
        <th scope="row">{row.name}</th>
        {columns.map(column => <td key={column.label}>{column.value(row)}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function MatchStatsContent({ players, matchId, map }: { players: ExtraStatLine[]; matchId: string; map: string }) {
  const load = publishedReview(matchId);
  const [data, setData] = useState<{ stats?: ReplayPlayerStats[] }>();
  const [group, setGroup] = useState<"teamplay" | "utility">("teamplay");
  useEffect(() => {
    let active = true;
    load?.().then(review => { if (active) setData({ stats: review.matchStats }); })
      .catch(() => { if (active) setData({}); });
    return () => { active = false; };
  }, [load]);
  const rows = players.map(feed => ({ key: feed.steam64_id, name: feed.name, feed, replay: lookupReplayRow(feed, data?.stats) }));
  return <>
    <div className="view-tabs more-stats__tabs" role="group" aria-label="Extra stat groups">
      <button type="button" aria-pressed={group === "teamplay"} onClick={() => setGroup("teamplay")}>Teamplay</button>
      <button type="button" aria-pressed={group === "utility"} onClick={() => setGroup("utility")}>Aim &amp; utility</button>
    </div>
    <ExtraStatsTable label={`${map} ${group === "teamplay" ? "teamplay" : "aim and utility"} stats`}
      columns={group === "teamplay" ? teamplayColumns : utilityColumns} rows={rows} />
    {group === "teamplay" && <p className="more-stats__note" role="status">{load && !data ? "Loading replay stats…"
      : data?.stats?.length ? "Demo-based team flash counts exclude self-flashes. A dash means the stat is unavailable."
        : "Team kills, friendly damage and self-flashes will appear after the demo is analyzed. Leetify’s team flash count can include self-flashes."}</p>}
  </>;
}

export function MoreMatchStats({ players, matchId, map }: { players: ExtraStatLine[]; matchId: string; map: string }) {
  const [open, setOpen] = useState(false);
  if (!players.length) return null;
  return <details className="more-stats" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>More match stats</summary>
    {open && <MatchStatsContent players={players} matchId={matchId} map={map} />}
  </details>;
}

export function ReplayExtraStats({ stats }: { stats?: ReplayPlayerStats[] }) {
  if (!stats?.length) return null;
  const rows = [...stats].sort((a, b) => a.initialSide.localeCompare(b.initialSide) || a.name.localeCompare(b.name))
    .map((replay, index) => ({ key: String(index), name: `${replay.name} · ${replay.initialSide} start`, replay }));
  return <details className="more-stats">
    <summary>Match teamplay stats</summary>
    <ExtraStatsTable label="Replay teamplay stats" columns={replayColumns} rows={rows} />
  </details>;
}
