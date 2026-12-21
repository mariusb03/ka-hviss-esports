import { isFlag, usePreference } from "./usePreference";
import ScrollRow from "./ScrollRow";
import { Season } from "./Season";
import { AwardShelf } from "./AwardShelf";
import { Podium } from "./Competition";
import { useMemo, useState } from "react";
import {
  buildExtraLeaders,
  formatExtraStat,
  isAverage,
  performanceMetrics,
  replayMetrics,
  teamplayMetrics,
  utilityMetrics,
  type ExtraMetric,
  type StatLeader,
} from "../data/extra-match-stats";
import type { ArchivedStatMatch } from "../data/match-stat-history";
import { loadTeamHistory } from "../data/team-history";
import { filterLeaderboardMatches, leaderboardYears, premierSeasons } from "../data/leaderboard-periods";
import { buildTeamMapRecord } from "../data/team-map-record";
import { players } from "../data/players";
import { useResource } from "../data/use-resource";
import stats from "virtual:nupix-replay-stats";
import type { ReplayPlayerStats } from "../replay/review";
import TeamMapRecord from "./TeamMapRecord";
import "./Leaderboards.css";

const roster = new Map(players.map((player) => [player.steamId, player.name]));
const portraits = new Map(players.map((player) => [player.steamId, player.image]));
const groups = [
  { id: "performance", name: "Performance", metrics: performanceMetrics },
  { id: "teamplay", name: "Teamplay", metrics: teamplayMetrics.filter((m) => !replayMetrics.includes(m)) },
  { id: "utility", name: "Aim & utility", metrics: utilityMetrics },
  { id: "reverse", name: "Reverse", metrics: replayMetrics },
] as const;
const allMetrics = groups.flatMap((g) => g.metrics);
type Group = (typeof groups)[number]["id"] | "all" | "maps" | "favorites" | "awards";
function validGroup(value: unknown): value is Group {
  return (
    value === "all" ||
    value === "awards" ||
    value === "maps" ||
    value === "favorites" ||
    groups.some((g) => g.id === value)
  );
}

type LeaderboardHistory = {
  matches: ArchivedStatMatch[];
  archived: Set<string>;
  replays: Map<string, ReplayPlayerStats[]>;
  live: boolean;
};

function RankMove({ row, previous }: { row: StatLeader; previous: StatLeader[] }) {
  const before = previous.find((p) => p.id === row.id)?.rank;
  if (before == null || before === row.rank) return null;
  const delta = before - row.rank;
  return (
    <span aria-label={(delta > 0 ? "Up " : "Down ") + Math.abs(delta) + " places"}>
      {" "}
      · {delta > 0 ? "↑" : "↓"}
      {Math.abs(delta)}
    </span>
  );
}

function Rankings({
  rows,
  metric,
  maximum,
  previous,
}: {
  previous: StatLeader[];
  rows: StatLeader[];
  metric: ExtraMetric;
  maximum: number;
}) {
  return (
    <ol className="leaderboard-positions" aria-label={`${metric.label} ranking`}>
      {rows.map((row) => (
        <li key={row.id} className={row.rank === 1 && row.value > 0 ? "leaderboard-position--first" : undefined}>
          <span className="leaderboard-place">
            <span className="sr-only">Rank </span>
            {row.rank}
          </span>
          <img src={portraits.get(row.id)} alt="" width="32" height="32" loading="lazy" />
          <div className="leaderboard-player">
            <a href={`#player/${row.id}`}>{row.name}</a>
            <small>
              {row.matches} {row.matches === 1 ? "match" : "matches"}
              <RankMove row={row} previous={previous} />
            </small>
          </div>
          <strong>{formatExtraStat(row.value, metric.unit)}</strong>
          {maximum > 0 && (
            <span
              className="leaderboard-meter"
              aria-hidden="true"
              style={{ width: (row.value / maximum) * 100 + "%" }}
            />
          )}
        </li>
      ))}
    </ol>
  );
}

function StatCard({
  myId,
  favorite,
  toggle,
  minimum,
  compact,
  metric,
  rows,
  previous,
}: {
  favorite: boolean;
  toggle: () => void;
  minimum: number;
  compact?: boolean;
  myId: string | null;
  metric: ExtraMetric;
  rows: StatLeader[];
  previous: StatLeader[];
}) {
  const mine = rows.find((row) => row.id === myId);
  const target = rows.findLast((r) => mine && r.rank < mine.rank);
  const maximum =
    metric.order !== "asc" && rows.every((row) => row.value >= 0)
      ? Math.max(0, ...rows.map((row) => row.value))
      : 0;
  const measure = metric.order === "asc" ? "Fastest average" : isAverage(metric) ? "Match average" : "Total";
  return (
    <article
      className={`leaderboard-card leaderboard-card--${metric.source}`}
      aria-labelledby={`leaderboard-${metric.id}`}
    >
      <header>
        <button
          type="button"
          className="rank-favorite"
          aria-pressed={favorite}
          aria-label={"Favorite " + metric.label}
          onClick={toggle}
        >
          {favorite ? "★" : "☆"}
        </button>
        <h3 id={`leaderboard-${metric.id}`}>{metric.label}</h3>
        <p>
          {measure} · {metric.source === "demo" ? "CS2 demos" : "Leetify"}
        </p>
      </header>
      {rows.length ? (
        <>
          {!compact && rows[0].value > 0 ? (
            <Podium rows={rows} previous={previous} metric={metric} />
          ) : (
            <Rankings previous={previous} maximum={maximum} rows={rows.slice(0, 3)} metric={metric} />
          )}
          {mine && (
            <a className="my-rank" href={"#player/" + mine.id}>
              You · #{mine.rank} · {formatExtraStat(mine.value, metric.unit)}{" "}
              {target &&
                " · " +
                  formatExtraStat(Math.abs(target.value - mine.value), metric.unit) +
                  " behind #" +
                  target.rank}
            </a>
          )}
          {rows.length > 3 && (
            <details className="leaderboard-more">
              <summary>See all {rows.length} players</summary>
              <Rankings previous={previous} maximum={maximum} rows={rows.slice(3)} metric={metric} />
            </details>
          )}
        </>
      ) : (
        <p className="leaderboard-card__empty">
          {minimum > 1 ? "No player has " + minimum + " recorded games for this stat." : "No recorded values yet."}
        </p>
      )}
    </article>
  );
}

async function loadLeaderboard(signal: AbortSignal): Promise<LeaderboardHistory> {
  const { archive, matches, live } = await loadTeamHistory(signal);
  const replays = new Map<string, ReplayPlayerStats[]>();
  for (const { id, previousIds } of matches) {
    for (const key of [id, ...(previousIds ?? [])]) {
      const rows = stats[key];
      if (rows?.length) {
        replays.set(id, rows);
        break;
      }
    }
  }
  const archived = new Set(archive.flatMap(({ id, key, previousIds }) => [key, id, ...(previousIds ?? [])]));
  return { matches, archived, replays, live };
}

export default function Leaderboards() {
  const [myId] = useState(() => {
    try {
      return localStorage.getItem("nupix:me");
    } catch {
      return null;
    }
  });
  const { data: history, error, retry } = useResource(loadLeaderboard);
  const [group, setGroup] = usePreference<Group>("nupix:ranking-group", "all", validGroup);
  const [favorites, saveFavorites] = usePreference<string[]>(
    "nupix:ranking-stars",
    [],
    (v): v is string[] => Array.isArray(v) && v.every((id) => allMetrics.some((m) => m.id === id)),
  );
  const sections =
    group === "favorites"
      ? [{ id: "favorites", name: "Favorites", metrics: allMetrics.filter((m) => favorites.includes(m.id)) }]
      : groups.filter((item) => group === "all" || item.id === group);
  const [minimum, min] = useState(1),
    [compact, condense] = usePreference("nupix:ranking-compact", false, isFlag);
  const [perMatch, setPerMatch] = useState(false);
  const [year, setYear] = useState("");
  const [season, setSeason] = useState<number>();
  const [from, since] = useState(""),
    [to, until] = useState("");
  const filtering = Boolean(from || to) || Boolean(year) || season !== undefined;
  const years = useMemo(() => leaderboardYears(history?.matches ?? []), [history]);
  const result = useMemo(() => {
    if (!history) return null;
    const matches = filterLeaderboardMatches(history.matches, year, season).filter(
      (g) => (!from || g.finishedAt.slice(0, 10) >= from) && (!to || g.finishedAt.slice(0, 10) <= to),
    );
    const saved = matches.filter(({ key, id, previousIds }) =>
      [key, id, ...(previousIds ?? [])].some((match) => history.archived.has(match)),
    ).length;
    return {
      ...buildExtraLeaders(matches, history.replays, roster, perMatch, minimum),
      saved,
      matches,
      previous: buildExtraLeaders(matches.slice(1), history.replays, roster, perMatch, minimum).rankings,
      maps: buildTeamMapRecord(matches),
    };
  }, [history, year, season, perMatch, minimum, from, to]);

  function clearPeriod() {
    min(1);
    since("");
    until("");
    setYear("");
    setSeason(undefined);
  }

  return (
    <section className="leaderboards-page" aria-labelledby="leaderboards-title">
      <div className="leaderboards-header">
        <div>
          <h1 id="leaderboards-title">Leaderboards</h1>
        </div>
        {result && (
          <div className="leaderboard-coverage" aria-live="polite" aria-atomic="true">
            <span>
              <strong>{result.matchCount}</strong> {result.matchCount === 1 ? "match" : "matches"}
            </span>
            {result.saved !== result.matchCount && (
              <span>
                <strong>{result.saved}</strong> archived
              </span>
            )}
            <span>
              <strong>{result.replayCount}</strong> with replay player stats
            </span>
          </div>
        )}
      </div>
      {error ? (
        <div className="leaderboard-status">
          <p role="status">Match history is temporarily unavailable.</p>
          <button className="surface-button" type="button" onClick={retry}>
            Retry
          </button>
        </div>
      ) : !result || !history ? (
        <p className="leaderboard-status" role="status">
          Loading leaderboards…
        </p>
      ) : (
        <>
          {!history.live && (
            <p className="leaderboard-status" role="status">
              Showing saved history while the live feed is unavailable.
            </p>
          )}
          {history.matches.length > 0 && (
            <div className="leaderboard-periods" role="group" aria-label="Match period">
              <label>
                <span id="leaderboard-year-label">Year</span>
                <select
                  aria-labelledby="leaderboard-year-label"
                  value={year}
                  onChange={(event) => setYear(event.target.value)}
                >
                  <option value="">All-time</option>
                  {years.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span id="leaderboard-season-label">Premier season</span>
                <select
                  aria-labelledby="leaderboard-season-label"
                  value={season ?? ""}
                  onChange={(event) => setSeason(event.target.value ? Number(event.target.value) : undefined)}
                >
                  <option value="">All modes</option>
                  {premierSeasons.map((value) => (
                    <option key={value} value={value}>
                      Season {value}
                    </option>
                  ))}
                </select>
              </label>
              <details className="custom-period">
                <summary>
                  Filters{minimum > 1 ? " · " + minimum + "+ games" : ""}
                  {from || to ? " · Dates" : ""}
                  {compact ? " · Compact" : ""}
                </summary>
                <div className="pills board-options">
                  <label>
                    Min. games{" "}
                    <select
                      aria-label="Minimum recorded matches"
                      value={minimum}
                      onChange={(e) => min(+e.target.value)}
                    >
                      {[1, 3, 5, 10, 25, 50].map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <button aria-pressed={compact} onClick={() => condense(!compact)}>
                    Compact top 3
                  </button>
                </div>

                <div>
                  <label>
                    From UTC
                    <input type="date" value={from} max={to} onChange={(e) => since(e.target.value)} />
                  </label>
                  <label>
                    Through UTC
                    <input type="date" value={to} min={from} onChange={(e) => until(e.target.value)} />
                  </label>
                  {from && to && from > to && <p role="alert">Start must precede end.</p>}
                </div>
                <details className="leader-extras">
                  <summary>How rankings work</summary>{" "}
                  <p className="leaderboards-note">
                    Each player needs the selected minimum for each stat. Totals add counts. Ratings, percentages,
                    time, damage per round, unused utility per death and enemies per flash always average eligible
                    games equally. Enemies per flash requires at least one throw. Reverse ranks the most mishaps
                    first.
                  </p>
                  <p className="leaderboards-note">
                    Arrows show rank changes since the latest team match in this period. Gaps use the same units as
                    each stat.
                  </p>
                </details>
              </details>
              <button
                className="surface-button"
                type="button"
                disabled={!filtering && minimum === 1}
                onClick={clearPeriod}
              >
                Clear filters
              </button>
            </div>
          )}
          {result.matchCount === 0 ? (
            <p className="leaderboard-status" role="status">
              {filtering ? "No team matches in this period." : "No team matches are available yet."}
            </p>
          ) : (
            <>
              <div className="view-tabs">
                <button aria-pressed={!perMatch} onClick={() => setPerMatch(false)}>
                  Totals
                </button>
                <button aria-pressed={perMatch} onClick={() => setPerMatch(true)}>
                  Per match
                </button>
              </div>

              <select
                className="ranking-group-picker"
                aria-label="Stat group"
                value={group}
                onChange={(event) => {
                  if (validGroup(event.target.value)) setGroup(event.target.value);
                }}
              >
                <option value="all">All stats</option>
                <option value="favorites">★ Favorites ({favorites.length})</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
                <option value="maps">Maps</option>
                <option value="awards">Records &amp; awards</option>
              </select>
              <ScrollRow
                subject="stat groups"
                className="view-tabs leaderboard-groups"
                role="group"
                aria-label="Leaderboard stat groups"
              >
                <button type="button" aria-pressed={group === "all"} onClick={() => setGroup("all")}>
                  All stats
                </button>
                <button type="button" aria-pressed={group === "favorites"} onClick={() => setGroup("favorites")}>
                  ★ Favorites ({favorites.length})
                </button>
                {groups.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={group === item.id}
                    onClick={() => setGroup(item.id)}
                  >
                    {item.name}
                  </button>
                ))}
                <button type="button" aria-pressed={group === "maps"} onClick={() => setGroup("maps")}>
                  Maps
                </button>
                <button type="button" aria-pressed={group === "awards"} onClick={() => setGroup("awards")}>
                  Records &amp; awards
                </button>
              </ScrollRow>
              {group === "maps" && <TeamMapRecord maps={result.maps} matchCount={result.matchCount} />}
              {group === "favorites" && !favorites.length && (
                <p role="status" className="leaderboard-status">
                  Choose a star on any stat to save it here on this browser.{" "}
                  <button onClick={() => setGroup("all")}>Browse all stats</button>
                </p>
              )}
              {sections
                .filter((item) => item.metrics.length)
                .map((item) => (
                  <section
                    className="leaderboard-section"
                    key={item.id}
                    aria-labelledby={`leaderboard-group-${item.id}`}
                  >
                    <h2 id={`leaderboard-group-${item.id}`}>{item.name}</h2>
                    <div className={"leaderboard-grid" + (compact ? " is-short" : "")}>
                      {item.metrics.map((metric) => (
                        <StatCard
                          minimum={minimum}
                          favorite={favorites.includes(metric.id)}
                          toggle={() =>
                            saveFavorites(
                              favorites.includes(metric.id)
                                ? favorites.filter((id) => id !== metric.id)
                                : [...favorites, metric.id],
                            )
                          }
                          compact={compact}
                          myId={myId}
                          previous={result.previous.get(metric.id) ?? []}
                          key={metric.id}
                          metric={perMatch && !isAverage(metric) ? { ...metric, unit: "decimal" } : metric}
                          rows={result.rankings.get(metric.id) ?? []}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              {group === "awards" && (
                <section className="leader-extras">
                  <h2>Records &amp; awards</h2>
                  <p className="leaderboards-note">
                    Records, awards and clips use the selected period and their own eligibility rules. The minimum
                    of {minimum} {minimum === 1 ? "game" : "games"} per stat applies to ranked leaders in the Hall
                    of Shame.
                  </p>
                  <Season games={result.matches} board={result.rankings} perMatch={perMatch} />
                  {!perMatch && <AwardShelf matches={result.matches} />}
                  {!filtering && minimum === 1 && !perMatch && (
                    <details className="hall">
                      <summary>Hall of Fame · All-time records</summary>
                      <div>
                        {groups
                          .flatMap((g) => g.metrics)
                          .map((metric) => {
                            const rows = result.rankings.get(metric.id) ?? [];
                            if (!(rows[0]?.value > 0)) return null;
                            return (
                              <p key={metric.id}>
                                <small>{metric.label}</small>
                                <strong>
                                  {rows
                                    .filter((r) => r.rank === 1)
                                    .map((r) => r.name)
                                    .join(" · ")}
                                </strong>{" "}
                                {formatExtraStat(rows[0].value, metric.unit)}
                              </p>
                            );
                          })}
                      </div>
                    </details>
                  )}
                </section>
              )}
              <p className="leaderboards-note">
                Saved matches keep counting as new ones are added. Averages give each match with a recorded value
                equal weight. Demo cards use analyzed CS2 replays. Team flashed counts flashes of teammates
                separately from self-flashes.
              </p>
              <a className="matches__credit" href="https://leetify.com/">
                Data provided by Leetify
              </a>
            </>
          )}
        </>
      )}
    </section>
  );
}
