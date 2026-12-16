import ScrollRow from "./ScrollRow";
import { createPortal } from "react-dom";
import { useState } from "react";
import "./MatchScoreboard.css";
import { formatExtraStat } from "../data/extra-match-stats";
import {
  bestScoreboardValue,
  nextScoreboardSort,
  scoreboardStats,
  sortScoreboardPlayers,
  type ScoreboardColumn,
  type ScoreboardPlayer,
  type ScoreboardSort,
  type ScoreboardStat,
} from "../data/match-scoreboard";

const definitions: Record<string, string> = {
  kills: "Opponents eliminated",
  deaths: "Times eliminated",
  assists: "Kills assisted",
  "cs-rating": "Premier rating after this match",
  change: "Premier points gained or lost",
  leetify: "Leetify rating for this match",
  kd: "Kills per death",
  adr: "Average damage per round",
};
function SortableHeader({
  column,
  sort,
  onSort,
}: {
  column: ScoreboardColumn;
  sort?: ScoreboardSort;
  onSort: (column: ScoreboardColumn) => void;
}) {
  const [tip, show] = useState<{ left: number; top: number }>();
  function explain(el: HTMLElement) {
    const rect = el.getBoundingClientRect();
    show({
      left: Math.max(8, Math.min(innerWidth - 248, rect.left)),
      top: rect.top > 130 ? rect.top - 8 : rect.bottom + 108,
    });
  }
  const direction = sort?.column === column ? sort.direction : undefined;
  const label = column === "player" ? "Player" : column.label;
  const name = column === "player" ? label : (column.name ?? label);
  const subtitle = column === "player" ? undefined : column.subtitle;
  const description = column === "player" ? undefined : (column.description ?? definitions[column.id]);
  return (
    <th scope="col" aria-sort={direction}>
      <button
        className="match-scoreboard__sort"
        type="button"
        onClick={() => onSort(column)}
        title={name + " · Sort column"}
        aria-label={`Sort by ${name}`}
        aria-description={description}
        onMouseEnter={(e) => explain(e.currentTarget)}
        onMouseLeave={() => show(undefined)}
        onFocus={(e) => explain(e.currentTarget)}
        onBlur={() => show(undefined)}
        onKeyDown={(e) => {
          if (e.key === "Escape") show(undefined);
        }}
        onClickCapture={() => show(undefined)}
      >
        <span>
          {label}
          {subtitle && <small>{subtitle}</small>}
        </span>
        <span className="match-scoreboard__arrow" aria-hidden="true">
          {direction === "ascending" ? "↑" : direction === "descending" ? "↓" : "↕"}
        </span>
      </button>
      {tip &&
        description &&
        createPortal(
          <span aria-hidden="true" className="stat-tip" style={tip}>
            {description}
          </span>,
          document.body,
        )}
    </th>
  );
}

export default function MatchScoreboard({
  players,
  map,
  rosterIds,
  label = `${map} team scoreboard`,
  columns = scoreboardStats,
  playerLink,
  pinned,
}: {
  players: ScoreboardPlayer[];
  map: string;
  rosterIds: ReadonlySet<string>;
  label?: string;
  columns?: readonly ScoreboardStat[];
  pinned?: string;
  playerLink?: (player: ScoreboardPlayer) => string;
}) {
  const [sort, setSort] = useState<ScoreboardSort>();
  const visibleSort = sort && (sort.column === "player" || columns.includes(sort.column)) ? sort : undefined;
  const rows = sortScoreboardPlayers(players, visibleSort).toSorted(
    (a, b) => Number(b.steam64_id === pinned) - Number(a.steam64_id === pinned),
  );
  const stats = columns.map((column) => ({ column, best: bestScoreboardValue(players, column) }));
  const onSort = (column: ScoreboardColumn) => setSort((current) => nextScoreboardSort(current, column));

  return (
    <ScrollRow subject="scoreboard" className="scoreboard-scroll" tabIndex={0} role="region" aria-label={label}>
      <table className="scoreboard match-scoreboard">
        <caption className="sr-only">{label}. Select a column to sort.</caption>
        <thead>
          <tr>
            <SortableHeader column="player" sort={sort} onSort={onSort} />
            {stats.map(({ column }) => (
              <SortableHeader key={column.id} column={column} sort={sort} onSort={onSort} />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((player) => (
            <tr key={player.steam64_id} data-pinned={pinned === player.steam64_id || undefined}>
              <th scope="row">
                {playerLink ? (
                  <a className="match-scoreboard__player" href={playerLink(player)}>
                    {player.name}
                  </a>
                ) : (
                  player.name
                )}
                {rosterIds.has(player.steam64_id) && <span className="roster-tag">Nupix</span>}
              </th>
              {stats.map(({ column, best }) => {
                const raw = column.read(player);
                const value = typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
                const trend = column.signed && value ? (value > 0 ? "stat-up" : "stat-down") : undefined;
                return (
                  <td
                    key={column.id}
                    className={trend}
                    data-best={(best !== undefined && value === best) || undefined}
                  >
                    {(column.format ?? formatExtraStat)(value)}
                    {best !== undefined && value === best && (
                      <>
                        <span className="match-scoreboard__star" aria-hidden="true" title="Best on team">
                          ★
                        </span>
                        <span className="sr-only"> Best on team</span>
                      </>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length + 1}>Team stats unavailable for this game.</td>
            </tr>
          )}
        </tbody>
      </table>
    </ScrollRow>
  );
}
