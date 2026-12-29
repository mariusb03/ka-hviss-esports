import ScrollRow from "./ScrollRow";
import { useEffect, useState } from "react";
import {
  formatExtraStat,
  lookupReplayRow,
  replayMetrics,
  teamplayMetrics,
  utilityMetrics,
  type ExtraMetric,
  type ExtraStatLine,
  type StatRow,
} from "../data/extra-match-stats";
import { publishedReview } from "../replay/published";
import type { ReplayPlayerStats } from "../replay/review";
import "./MoreMatchStats.css";

type Row = StatRow & { key: string; name: string };
const matchUtility: ExtraMetric[] = [
  {
    id: "spotted-accuracy",
    label: "Spotted accuracy",
    source: "leetify",
    unit: "percent",
    read: ({ feed }) => feed?.accuracy_enemy_spotted,
  },
  {
    id: "enemy-he-damage",
    label: "Average enemy HE damage",
    source: "leetify",
    unit: "decimal",
    read: ({ feed }) => (feed?.he_thrown ? feed.he_foes_damage_avg : undefined),
  },
  ...utilityMetrics,
];

function ExtraStatsTable({ label, columns, rows }: { label: string; columns: ExtraMetric[]; rows: Row[] }) {
  return (
    <ScrollRow
      subject="scoreboard"
      className="scoreboard-scroll more-stats__scroll"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table className="scoreboard more-stats__table">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th scope="col">Player</th>
            {columns.map((column) => (
              <th key={column.id} scope="col">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.name}</th>
              {columns.map((column) => {
                const value = column.read(row) ?? column.fallback?.(row.feed);
                return (
                  <td key={column.id}>
                    {column.unit === "percent" && typeof value === "number" && value >= 0 && value <= 1 && (
                      <i className="stat-fill" aria-hidden="true" style={{ width: value * 100 + "%" }} />
                    )}
                    {formatExtraStat(value, column.unit)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollRow>
  );
}

function MatchStatsContent({ players, matchId, map }: { players: ExtraStatLine[]; matchId: string; map: string }) {
  const load = publishedReview(matchId);
  const [data, setData] = useState<{ stats?: ReplayPlayerStats[] }>();
  const [group, setGroup] = useState<"teamplay" | "utility">("teamplay");
  useEffect(() => {
    let active = true;
    load?.()
      .then((review) => {
        if (active) setData({ stats: review.matchStats });
      })
      .catch(() => {
        if (active) setData({});
      });
    return () => {
      active = false;
    };
  }, [load]);
  const rows = players.map((feed) => ({
    key: feed.steam64_id,
    name: feed.name,
    feed,
    replay: lookupReplayRow(feed, data?.stats),
  }));
  return (
    <>
      <div className="view-tabs more-stats__tabs" role="group" aria-label="Extra stat groups">
        <button type="button" aria-pressed={group === "teamplay"} onClick={() => setGroup("teamplay")}>
          Teamplay
        </button>
        <button type="button" aria-pressed={group === "utility"} onClick={() => setGroup("utility")}>
          Aim &amp; utility
        </button>
      </div>
      <ExtraStatsTable
        label={`${map} ${group === "teamplay" ? "teamplay" : "aim and utility"} stats`}
        columns={group === "teamplay" ? teamplayMetrics : matchUtility}
        rows={rows}
      />
      {group === "teamplay" && (
        <p className="more-stats__note" role="status">
          {load && !data
            ? "Loading replay stats…"
            : data?.stats?.length
              ? "Demo-based team flash counts exclude self-flashes. A dash means the stat is unavailable."
              : "Team kills, friendly damage and self-flashes will appear after the demo is analyzed. Leetify’s team flash count can include self-flashes."}
        </p>
      )}
    </>
  );
}

export function MoreMatchStats({
  players,
  matchId,
  map,
}: {
  players: ExtraStatLine[];
  matchId: string;
  map: string;
}) {
  const [open, setOpen] = useState(false);
  if (!players.length) return null;
  return (
    <details className="more-stats" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>More match stats</summary>
      {open && <MatchStatsContent players={players} matchId={matchId} map={map} />}
    </details>
  );
}

export function ReplayExtraStats({ stats }: { stats?: ReplayPlayerStats[] }) {
  if (!stats?.length) return null;
  const rows = [...stats]
    .sort((a, b) => a.initialSide.localeCompare(b.initialSide) || a.name.localeCompare(b.name))
    .map((replay, index) => ({
      key: String(index),
      name: `${replay.name} · ${replay.initialSide} start`,
      replay,
    }));
  return (
    <details className="more-stats">
      <summary>Match teamplay stats</summary>
      <ExtraStatsTable label="Replay teamplay stats" columns={replayMetrics} rows={rows} />
    </details>
  );
}
