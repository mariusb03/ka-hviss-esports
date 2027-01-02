import { players as roster } from "../data/players";
import { portrait } from "../data/stage";
import { tier } from "../data/premier-tier";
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
  short,
  sort,
  onSort,
}: {
  column: ScoreboardColumn;
  short?: string;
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
          {short ?? label}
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
  feature,
}: {
  players: ScoreboardPlayer[];
  map: string;
  rosterIds: ReadonlySet<string>;
  label?: string;
  columns?: readonly ScoreboardStat[];
  pinned?: string;
  feature?: { compare: boolean; active?: string; select: (id: string) => void };
  playerLink?: (player: ScoreboardPlayer) => string;
}) {
  const [sort, setSort] = useState<ScoreboardSort>();
  const visibleSort = sort && (sort.column === "player" || columns.includes(sort.column)) ? sort : undefined;
  const rows = sortScoreboardPlayers(players, visibleSort).toSorted(
    (a, b) => Number(b.steam64_id === pinned) - Number(a.steam64_id === pinned),
  );
  const peak = Math.max(0, ...players.map((p) => p.dpr ?? 0));
  const candidates = feature ? players.filter((p) => rosterIds.has(p.steam64_id)) : players;
  const stats = columns.map((column) => ({
    column,
    best:
      feature &&
      (!feature.compare ||
        !["kills", "adr", "leetify"].includes(column.id) ||
        candidates.length < 2 ||
        candidates.some((p) => column.read(p) == null))
        ? undefined
        : bestScoreboardValue(candidates, column),
  }));
  const onSort = (column: ScoreboardColumn) => setSort((current) => nextScoreboardSort(current, column));

  return (
    <ScrollRow subject="scoreboard" className="scoreboard-scroll" tabIndex={0} role="region" aria-label={label}>
      <table className="scoreboard match-scoreboard">
        <caption className="sr-only">{label}. Select a column to sort.</caption>
        <thead>
          <tr>
            <SortableHeader
              short={feature ? "Squad / " + players.length : undefined}
              column="player"
              sort={sort}
              onSort={onSort}
            />
            {stats.map(({ column }) => (
              <SortableHeader
                short={
                  feature
                    ? column.id === "leetify"
                      ? "Rating"
                      : column.id === "personal-form"
                        ? "Form"
                        : undefined
                    : undefined
                }
                key={column.id}
                column={column}
                sort={sort}
                onSort={onSort}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((player) => {
            const member = feature && roster.find((p) => p.steamId === player.steam64_id);
            return (
              <tr
                key={player.steam64_id}
                data-active={feature && feature.active === player.steam64_id}
                onClick={
                  feature
                    ? (e) => {
                        if ((e.target as Element).closest("a,button") || window.getSelection()?.toString()) return;
                        e.stopPropagation();
                        feature.select(player.steam64_id);
                      }
                    : undefined
                }
                data-pinned={pinned === player.steam64_id || undefined}
              >
                <th scope="row">
                  {feature && (
                    <button
                      className="mx-face"
                      aria-label={"Feature " + player.name}
                      aria-pressed={feature.active === player.steam64_id}
                      onClick={() => feature.select(player.steam64_id)}
                    >
                      {member ? <img {...portrait(member)} alt="" /> : player.name.slice(0, 1)}
                    </button>
                  )}
                  {playerLink ? (
                    <a className="match-scoreboard__player" href={playerLink(player)}>
                      {member?.name ?? player.name}
                    </a>
                  ) : (
                    player.name
                  )}
                  {!feature && rosterIds.has(player.steam64_id) && <span className="roster-tag">Nupix</span>}
                </th>
                {stats.map(({ column, best }) => {
                  const raw = column.read(player);
                  const value = typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
                  const trend = column.signed && value ? (value > 0 ? "stat-up" : "stat-down") : undefined;
                  return (
                    <td
                      key={column.id}
                      className={trend}
                      data-stat={column.id}
                      data-tier={feature && column.id === "cs-rating" && value ? tier(value) : undefined}
                      data-best={
                        (best !== undefined && value === best && (!feature || rosterIds.has(player.steam64_id))) ||
                        undefined
                      }
                    >
                      {feature && column.id === "adr" && peak > 0 && value != null && (
                        <span className="mx-meter" aria-hidden>
                          <i style={{ width: (100 * value) / peak + "%" }} />
                        </span>
                      )}
                      {(column.format ?? formatExtraStat)(value)}
                      {best !== undefined && value === best && (!feature || rosterIds.has(player.steam64_id)) && (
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
            );
          })}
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
