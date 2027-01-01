import { identity } from "../data/identity";
import HistoryNotice from "./HistoryNotice";
import ScrollRow from "./ScrollRow";
import { Season } from "./Season";
import { AwardShelf } from "./AwardShelf";
import { Podium } from "./Competition";
import { useEffect, useMemo, useState } from "react";
import {
  lookupReplayRow,
  buildExtraLeaders,
  formatExtraStat,
  isAverage,
  performanceMetrics,
  teamplayMetrics,
  utilityMetrics,
  type ExtraMetric,
  type StatLeader,
} from "../data/extra-match-stats";
import type { ArchivedStatMatch } from "../data/match-stat-history";
import { loadTeamHistory, type HistoryCoverage } from "../data/team-history";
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
  { id: "teamplay", name: "Teamplay", metrics: teamplayMetrics },
  { id: "utility", name: "Aim & utility", metrics: utilityMetrics },
] as const;
type LeaderboardHistory = {
  matches: ArchivedStatMatch[];
  archived: Set<string>;
  replays: Map<string, ReplayPlayerStats[]>;
  live: boolean;
  coverage: HistoryCoverage;
};

function Rankings({ rows, metric, maximum }: { rows: StatLeader[]; metric: ExtraMetric; maximum: number }) {
  return (
    <ol className="leaderboard-positions" aria-label={`${metric.label} ranking`}>
      {rows.map((row, i) => (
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
              {i > 0 &&
                (rows[i - 1].rank === row.rank
                  ? " · tied"
                  : " · gap " + formatExtraStat(Math.abs(row.value - rows[i - 1].value), metric.unit))}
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
  compact,
  featured,
  fresh,
  perMatch,
  metric,
  rows,
  previous,
}: {
  compact?: boolean;
  featured: boolean;
  fresh: boolean;
  perMatch: boolean;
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
  const measure =
    metric.order === "asc"
      ? "Fastest average"
      : isAverage(metric)
        ? "Match average"
        : perMatch
          ? "Per match"
          : "Total";
  const runner = rows[1];
  const gap = runner ? Math.abs(rows[0].value - runner.value) : 0;
  const displayGap =
    metric.unit === "percent" ? (gap * 100).toFixed(1) + " pp" : formatExtraStat(gap, metric.unit);
  const roundedZero = gap > 0 && !/[1-9]/.test(displayGap);
  const before = previous.find((r) => r.id === myId);
  const duel = featured
    ? rows
        .slice(1)
        .map((r, i) => ({ a: rows[i], b: r, gap: Math.abs(rows[i].value - r.value) }))
        .sort((a, b) => a.gap - b.gap)[0]
    : undefined;
  return (
    <article
      className={`leaderboard-card leaderboard-card--${metric.source}`}
      aria-labelledby={`leaderboard-${metric.id}`}
    >
      <header>
        <h3 id={`leaderboard-${metric.id}`}>{metric.label}</h3>
        <p>
          {measure} · {metric.source === "demo" ? "CS2 demos" : "Leetify"}
        </p>
      </header>
      {rows.length ? (
        <>
          {!compact ? (
            <Podium fresh={fresh} rows={rows} previous={previous} metric={metric} />
          ) : (
            <Rankings maximum={maximum} rows={rows.slice(0, 3)} metric={metric} />
          )}
          {runner && !compact && (
            <a className="podium-chase" href={"#compare/" + rows[0].id + "/" + runner.id}>
              <span>
                {rows[0].name} / {runner.name}
              </span>
              <b>{gap === 0 ? "Tied for first" : roundedZero ? "Compare" : displayGap + " gap"} ↗</b>
            </a>
          )}
          {featured && (
            <div className="rank-race" data-swap={fresh}>
              <strong>
                #{rows[0].rank} {rows[0].name} · {formatExtraStat(rows[0].value, metric.unit)} · {rows[0].matches}{" "}
                games
              </strong>
              {mine ? (
                <span>
                  You · {before && before.rank !== mine.rank ? <b>#{before.rank} → </b> : !before ? "New · " : ""}#
                  {mine.rank} · {mine.matches} games{" "}
                  {target
                    ? " · gap " + formatExtraStat(Math.abs(target.value - mine.value), metric.unit)
                    : " · leading"}
                </span>
              ) : (
                duel && (
                  <span>
                    Closest · {duel.a.name} / {duel.b.name} ·{" "}
                    {duel.gap ? formatExtraStat(duel.gap, metric.unit) + " apart" : "tied"}
                  </span>
                )
              )}
              <small>Since last eligible match · filters recalculate places</small>
            </div>
          )}
          {mine && !featured && (
            <a className="my-rank" href={"#player/" + mine.id}>
              You · #{mine.rank} · {formatExtraStat(mine.value, metric.unit)}{" "}
              {target &&
                " · " +
                  formatExtraStat(Math.abs(target.value - mine.value), metric.unit) +
                  " behind #" +
                  target.rank}
            </a>
          )}
          {!compact && rows.length > 3 && (
            <details className="leaderboard-more">
              <summary>
                More players <span>({rows.length - 3})</span>
              </summary>
              <Rankings maximum={maximum} rows={rows.slice(3)} metric={metric} />
            </details>
          )}
        </>
      ) : (
        <p className="leaderboard-card__empty">No recorded values yet.</p>
      )}
    </article>
  );
}

async function loadLeaderboard(signal: AbortSignal): Promise<LeaderboardHistory> {
  const { archive, matches, live, coverage } = await loadTeamHistory(signal);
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
  return { matches, archived, replays, live, coverage };
}

export default function Leaderboards() {
  const [myId] = useState(() => identity()?.steamId ?? null);
  const { data: history, error, retry } = useResource(loadLeaderboard);
  const [group, setGroup] = useState<(typeof groups)[number]["id"] | "all" | "maps">("performance");
  const [minimum, min] = useState(1),
    [compact, condense] = useState(false);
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
    const previous = new Map<string, StatLeader[]>();
    const baseline = new Map<number, ReturnType<typeof buildExtraLeaders>>();
    for (const category of groups) {
      for (const metric of category.metrics) {
        const index = matches.findIndex((g) =>
          g.stats.some((feed) => {
            if (!roster.has(feed.steam64_id)) return false;
            const value = metric.read({ feed, replay: lookupReplayRow(feed, history.replays.get(g.id)) });
            return value != null && Number.isFinite(value) && (metric.unit !== "ms" || value > 0);
          }),
        );
        if (index < 0) continue;
        if (!baseline.has(index))
          baseline.set(
            index,
            buildExtraLeaders(matches.slice(index + 1), history.replays, roster, perMatch, minimum),
          );
        previous.set(metric.id, baseline.get(index)?.rankings.get(metric.id) ?? []);
      }
    }
    const saved = matches.filter(({ key, id, previousIds }) =>
      [key, id, ...(previousIds ?? [])].some((match) => history.archived.has(match)),
    ).length;
    return {
      ...buildExtraLeaders(matches, history.replays, roster, perMatch, minimum),
      saved,
      previous,
      matches,

      maps: buildTeamMapRecord(matches),
    };
  }, [history, year, season, perMatch, minimum, from, to]);

  const [seen] = useState(() => {
    try {
      return localStorage.getItem("nupix:rank-seen");
    } catch {
      return null;
    }
  });
  const newest = history?.matches[0]?.id;
  useEffect(() => {
    if (newest && history?.live)
      try {
        localStorage.setItem("nupix:rank-seen", newest);
      } catch {
        /* optional */
      }
  }, [newest, history?.live]);
  function clearPeriod() {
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
          <div className="board-links">
            <a className="cup-entry" href="#hub?tab=ranked">
              Ranked seasons ↗
            </a>{" "}
            <a className="cup-entry" href="#hub?tab=cup">
              Squad Cup · Weekly standings ↗
            </a>
          </div>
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
              <strong>{result.replayCount}</strong> with demo stats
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
          <HistoryNotice coverage={history.coverage} retry={retry} />
          {!history.live && (
            <p className="leaderboard-status" role="status">
              Showing saved history while the live feed is unavailable.{" "}
              <button type="button" onClick={retry}>
                Retry live feed
              </button>
            </p>
          )}
          {history.matches.length > 0 && (
            <div className="ranking-bar">
              <details className="period-picker">
                <summary>
                  Filters ·{" "}
                  {filtering
                    ? [year, season ? "Season " + season : "", from && "From " + from, to && "Through " + to]
                        .filter(Boolean)
                        .join(" · ")
                    : "All time"}{" "}
                  · {perMatch ? "Per match" : "Totals"} · {minimum}+ {minimum === 1 ? "game" : "games"}
                  {compact ? " · Compact" : ""}
                </summary>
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
                      <option value="">All seasons and modes</option>
                      {premierSeasons.map((value) => (
                        <option key={value} value={value}>
                          Season {value}
                        </option>
                      ))}
                    </select>
                  </label>
                  <details className="custom-period">
                    <summary>{from || to ? (from || "Start") + " → " + (to || "Today") : "Custom dates"}</summary>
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
                  </details>
                  <button className="surface-button" type="button" disabled={!filtering} onClick={clearPeriod}>
                    Clear filters
                  </button>
                </div>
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
              </details>
              <div className="ranking-controls" hidden={group === "maps"}>
                <small>Counting stats only</small>
                <div className="view-tabs">
                  <button aria-pressed={!perMatch} onClick={() => setPerMatch(false)}>
                    Totals
                  </button>
                  <button aria-pressed={perMatch} onClick={() => setPerMatch(true)}>
                    Per match
                  </button>
                </div>
              </div>
            </div>
          )}
          {result.matchCount === 0 ? (
            <p className="leaderboard-status" role="status">
              {filtering ? "No team matches in this period." : "No team matches are available yet."}
            </p>
          ) : (
            <>
              <ScrollRow
                subject="stat groups"
                className="view-tabs leaderboard-groups"
                role="group"
                aria-label="Leaderboard stat groups"
              >
                <button type="button" aria-pressed={group === "all"} onClick={() => setGroup("all")}>
                  All stats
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
              </ScrollRow>
              {group === "maps" && <TeamMapRecord maps={result.maps} matchCount={result.matchCount} />}
              {groups
                .filter((item) => group === "all" || item.id === group)
                .map((item) => (
                  <section
                    className="leaderboard-section"
                    key={item.id}
                    aria-labelledby={`leaderboard-group-${item.id}`}
                  >
                    <div className="stat-directory">
                      <h2 id={`leaderboard-group-${item.id}`}>{item.name}</h2>
                      <select
                        aria-label={"Jump to " + item.name + " stat"}
                        value=""
                        onChange={(e) => {
                          const heading = document.getElementById("leaderboard-" + e.target.value);
                          if (!heading) return;
                          heading.tabIndex = -1;
                          heading.focus({ preventScroll: true });
                          heading.scrollIntoView({ block: "center" });
                        }}
                      >
                        <option value="">Find a stat</option>
                        {item.metrics.map((metric) => (
                          <option key={metric.id} value={metric.id}>
                            {metric.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={"leaderboard-grid" + (compact ? " is-short" : "")}>
                      {item.metrics.map((metric, i) => (
                        <StatCard
                          fresh={
                            !!seen &&
                            seen === history.matches[1]?.id &&
                            history.live &&
                            !filtering &&
                            !perMatch &&
                            minimum === 1 &&
                            group === "performance"
                          }
                          featured={i === 0 && (group !== "all" || item.id === "performance")}
                          perMatch={perMatch}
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
              <div className="ranking-notes">
                <details className="leader-extras">
                  <summary>How rankings work</summary>{" "}
                  <p className="leaderboards-note">
                    Each stat uses only matches with a recorded value. Rates and averages stay unchanged.
                  </p>
                  <p className="leaderboards-note">
                    Arrows show rank changes since the latest match with a measured value for that stat. Gaps use
                    the same units as each stat.
                  </p>
                </details>
                <details className="leader-extras">
                  <summary>Records & awards</summary>
                  <Season games={result.matches} board={result.rankings} perMatch={perMatch} />
                  {!perMatch && <AwardShelf matches={result.matches} />}
                  {!filtering && !perMatch && (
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
                </details>
              </div>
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
