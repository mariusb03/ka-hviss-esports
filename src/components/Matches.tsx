import { sessionLink } from "../data/sessions";
import HistoryNotice from "./HistoryNotice";
import { uniquePlayerRows } from "../../shared/players";
import { Fragment, useSyncExternalStore, useMemo, useState, type ReactNode } from "react";
import { isFlag, usePreference } from "./usePreference";
import { tags } from "../features/matches/match-tags";
import { scoreboardStats } from "../data/match-scoreboard";
import { players } from "../data/players";
import { forecast, MatchPulse, sessionHeaders } from "../features/matches";
import { defaultMatchFilters } from "../features/matches/match-browsing";
import { useMatchBrowser } from "../features/matches/useMatchBrowser";
import competition from "virtual:nupix-replay-competition";
import { lookupReplayRow } from "../data/extra-match-stats";
import { MatchSpotlight, MatchStrip } from "./MatchSpotlight";
import type { MatchFeed } from "../data/feeds";

import { formatDate, formatGameMode, formatMapName } from "../data/match-format";
import { matchSummary, rosterIds, teamPlayers, type TeamMatch } from "../data/team-match";
import { canRecordHighlight } from "../replay/video-format";
import { MoreMatchStats } from "./MoreMatchStats";
import MatchAvailability from "./MatchAvailability";
import MatchScoreboard from "./MatchScoreboard";
import MatchShareCode from "./MatchShareCode";

import { MatchArena, MatchPoster, PlayLine } from "../features/matches/MatchArena";
import { Radar } from "../features/home/Arena";
import "./Matches.css";
import "../features/matches/impact.css";

const narrow = window.matchMedia("(max-width: 700px)");
function watchWidth(refresh: () => void) {
  narrow.addEventListener("change", refresh);
  return () => narrow.removeEventListener("change", refresh);
}
const coreStats = ["kills", "deaths", "assists", "adr", "leetify"];
const firstStats = [...coreStats, "personal-form", "change", "cs-rating"];
const priority = (id: string) => (firstStats.includes(id) ? firstStats.indexOf(id) : firstStats.length);
const matchColumns = scoreboardStats.toSorted((a, b) => priority(a.id) - priority(b.id));

function openReview(event: React.MouseEvent<HTMLElement>, id: string) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    !(event.target instanceof Element) ||
    event.target.closest(
      'a,button,summary,input,select,textarea,label,dialog,[popover],[role="button"],[contenteditable],.match-row__actions',
    ) ||
    window.getSelection()?.toString()
  )
    return;
  const href = "#review-" + id;
  if (event.metaKey || event.ctrlKey) window.open(href, "_blank", "noopener");
  else location.hash = href;
}
function MatchCard({
  match,
  prediction,
  columns,
  pinned,
  badges,
  compact,
  expanded,
  toggle,
  session,
}: {
  match: TeamMatch;
  columns: typeof scoreboardStats;
  pinned: string;
  badges: string[];
  compact: boolean;
  expanded: boolean;
  toggle: () => void;
  session: ReactNode;
  prediction: ReturnType<typeof forecast> | undefined;
}) {
  const [selected, select] = useState("");
  const [run, replay] = useState(0);
  const { main: side, score, outcome } = matchSummary(match);
  const teammates = (
    side ? teamPlayers(match, side.team_number) : match.stats.filter((row) => rosterIds.has(row.steam64_id))
  ).map((p) => ({
    ...p,
    competition: lookupReplayRow(p, competition[match.id]),
  }));
  const map = formatMapName(match.map_name);
  const rows = teammates.filter((p) => rosterIds.has(p.steam64_id));
  const active = teammates.find((r) => r.steam64_id === selected) ?? rows[0] ?? teammates[0];
  const title = map.charAt(0) + map.slice(1).toLowerCase() + " " + score;

  return (
    <article
      className={compact ? "mx-compact" : "mx-card"}
      data-result={outcome}
      aria-label={`${map} ${score} scoreboard`}
    >
      {!compact && (
        <MatchPoster
          run={run}
          match={match}
          row={active}
          top={
            !!side &&
            rows.length > 1 &&
            rows.every((p) => p.leetify_rating != null) &&
            !!active &&
            active.leetify_rating === rows[0]?.leetify_rating &&
            rosterIds.has(active.steam64_id)
          }
        />
      )}
      <MatchScoreboard
        feature={compact ? undefined : { active: active?.steam64_id, select, compare: Boolean(side) }}
        playerLink={(p) => "#review-" + match.id + "/stats?player=" + encodeURIComponent(p.steam64_id)}
        pinned={pinned}
        columns={columns}
        players={teammates}
        map={map}
        rosterIds={rosterIds}
      />
      <div className="strip">
        {!compact && side && <PlayLine rows={rows} />}
        {!compact && (
          <button
            className="extra"
            aria-expanded={expanded}
            aria-label={(expanded ? "Close " : "") + "Spotlight · " + title}
            title="Match spotlight"
            onClick={toggle}
          >
            ◉
          </button>
        )}
        <button
          className="extra"
          aria-label={"Match tools · " + title}
          title="Match tools and more stats"
          popoverTarget={"tools-" + match.id}
        >
          •••
        </button>
        {!compact && (
          <button
            className="rerun"
            aria-label={"Replay card animation · " + title}
            onClick={() => replay((n) => n + 1)}
          >
            ↻
          </button>
        )}
        <a href={"#review-" + match.id}>Review match&emsp;↗</a>
      </div>
      <div className="mx-tools" popover="auto" id={"tools-" + match.id}>
        <button className="surface-button" popoverTarget={"tools-" + match.id} popoverTargetAction="hide">
          Close
        </button>
        {session}
        <MatchPulse match={match} />
        <div className="match-row__info">
          {badges.length > 0 && (
            <div className="match-tags">
              {badges.map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          )}
          <div className="forecast">
            <small>{formatGameMode(match.data_source)} · Estimated odds</small>
            {prediction ? (
              <>
                <strong>
                  {prediction.win}% win <span> / {100 - prediction.win}% loss</span>
                </strong>
                <small>
                  {prediction.sample} prior games · {prediction.same} on {map}
                </small>
              </>
            ) : (
              <small>{prediction === undefined ? "Loading history…" : "Insufficient history"}</small>
            )}
          </div>
          <MatchAvailability compact id={match.id} mode={match.data_source} finishedAt={match.finished_at} />

          <div className="match-row__actions">
            {canRecordHighlight(match.finished_at) && match.data_source.startsWith("matchmaking") && (
              <a
                href={`nupix-record-match://${match.id}`}
                aria-label={`Record highlights for ${map}, ${score}, ${formatDate(match.finished_at)}`}
              >
                Record highlights
              </a>
            )}
            <a href={`https://leetify.com/app/match-details/${match.id}/overview`}>View on Leetify ↗</a>
            {match.data_source.startsWith("matchmaking") && (
              <MatchShareCode
                matchId={match.id}
                matchLabel={`${map}, ${score}, ${formatDate(match.finished_at)}`}
              />
            )}
          </div>
        </div>
        <MoreMatchStats players={teammates} matchId={match.id} map={map} />
      </div>{" "}
    </article>
  );
}

function focusMatchList(list: HTMLElement | null) {
  list?.scrollIntoView({ block: "start", behavior: "instant" });
  list?.focus({ preventScroll: true });
}

function Matches({ feed, focusList }: { feed: MatchFeed; focusList: boolean }) {
  const { data, loading, error, retry } = feed;
  const matches = useMemo(
    () => (data ?? []).map((match) => ({ ...match, stats: uniquePlayerRows(match.stats) })),
    [data],
  );
  const {
    limit,
    setLimit,
    archive,
    predictions,
    badges,
    badge,
    query,
    filtersInitiallyOpen,
    expanded,
    expand,
    updateFilters,
    map,
    roster,
    outcome,
    replaysOnly,
    filtered,
    availableMaps,
    availablePlayers,
    visibleMatches,
    results,
  } = useMatchBrowser(matches);
  const [paused, pause] = useState(false);

  const [compact, setCompact] = usePreference("nupix:compact-matches", false, isFlag);
  const [pinned, pin] = usePreference("nupix:pin", "", (v): v is string => typeof v === "string");
  const phone = useSyncExternalStore(watchWidth, () => narrow.matches);
  const [saved, hide] = usePreference<string[] | null>(
    "nupix:columns",
    null,
    (v): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string"),
  );
  const hidden =
    saved ?? matchColumns.filter((c) => !(phone ? coreStats : firstStats).includes(c.id)).map((c) => c.id);
  const columns = matchColumns.filter((c) => !hidden.includes(c.id));
  const sessions = sessionHeaders(matches, visibleMatches);
  const day = (match: TeamMatch) =>
    new Date(match.finished_at).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      weekday: "short",
      timeZone: "Europe/Oslo",
    });
  const board = (match: TeamMatch, session: ReactNode) => (
    <MatchCard
      compact={compact}
      session={session}
      expanded={expanded === match.id}
      toggle={() => expand(expanded === match.id ? "" : match.id)}
      match={match}
      columns={columns.length ? columns : matchColumns}
      pinned={pinned}
      badges={badges.get(match.id) ?? []}
      prediction={predictions.get(match.id)}
    />
  );
  return (
    <section
      ref={focusList ? focusMatchList : undefined}
      className="matches"
      data-paused={paused}
      data-compact={compact}
      id="match-list"
      aria-labelledby="matches-title"
      tabIndex={-1}
    >
      <Radar />
      {!compact && (
        <MatchArena
          games={matches}
          jump={(id) => {
            setLimit(Math.max(5, matches.length));
            updateFilters(defaultMatchFilters);
            requestAnimationFrame(() => {
              const el = document.getElementById("card-" + id);
              el?.focus({ preventScroll: true });
              el?.scrollIntoView({ block: "center" });
            });
          }}
        />
      )}
      <div className="mx-width">
        {archive.data && <HistoryNotice coverage={archive.data.coverage} retry={archive.retry} />}
        <div className="mx-controls">
          <div className="matches__header">
            {compact && <h1 id="matches-title">Recent matches</h1>}
            <details className="display-tools" open={Boolean(filtersInitiallyOpen)}>
              <summary>Filters & tools</summary>
              <p className="nupix-muted">Team games with at least two Nupix players.</p>
              <div className="matches__filters">
                {" "}
                <select
                  aria-label="Match story"
                  value={badge}
                  onChange={(e) => updateFilters({ badge: e.target.value })}
                >
                  <option value="">All stories</option>
                  {tags.map((tag) => (
                    <option key={tag}>{tag}</option>
                  ))}
                </select>
                {!loading && !error && matches.length > 0 && (
                  <>
                    <label>
                      Player{" "}
                      <select value={roster} onChange={(event) => updateFilters({ roster: event.target.value })}>
                        <option value="">All players</option>
                        {availablePlayers.map((player) => (
                          <option key={player.steamId} value={player.steamId}>
                            {player.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Result{" "}
                      <select value={outcome} onChange={(event) => updateFilters({ outcome: event.target.value })}>
                        <option value="">All results</option>
                        <option value="Win">Wins</option>
                        <option value="Loss">Losses</option>
                        <option value="Draw">Draws</option>
                      </select>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={replaysOnly}
                        onChange={(event) => updateFilters({ replaysOnly: event.target.checked })}
                      />{" "}
                      Replays only
                    </label>
                  </>
                )}
                <a href="#hub?tab=replays">Replay coverage →</a>
                <a href="#map-prep" className="back-link">
                  Map prep
                </a>
                <a href="#import" className="back-link">
                  Import demo
                </a>
              </div>{" "}
              <details className="forecast-help">
                <summary>How are odds estimated?</summary>Based on the last 40 decisive games in this mode ending
                over 24 hours earlier. Same-map games count twice. Four wins and four losses anchor small samples
                at 50%. Requires five games. Draws and opponent strength are excluded.
              </details>
            </details>
          </div>
          <div className="match-bar">
            <input
              type="search"
              aria-label="Search matches"
              placeholder={phone ? "Search" : "Map or player"}
              value={query}
              onChange={(e) => updateFilters({ query: e.target.value })}
            />
            <label>
              <select
                aria-label="Map"
                value={map}
                onChange={(event) => updateFilters({ map: event.target.value })}
              >
                <option value="">{phone ? "Maps" : "All maps"}</option>
                {availableMaps.map((name) => (
                  <option value={name} key={name}>
                    {formatMapName(name)}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="surface-button"
              aria-pressed={compact}
              onClick={() => {
                expand("");
                setCompact(!compact);
              }}
            >
              Compact
            </button>
            <button
              className="surface-button mx-fx"
              aria-label={paused ? "Play FX" : "Pause FX"}
              aria-pressed={paused}
              onClick={() => pause(!paused)}
            >
              {paused ? "▶" : "Ⅱ"} {phone ? "FX" : paused ? "Play FX" : "Pause FX"}
            </button>
            <details>
              <summary>Scoreboard</summary>
              <div className="board-options">
                <label>
                  Pin player{" "}
                  <select value={pinned} onChange={(e) => pin(e.target.value)}>
                    <option value="">No pin</option>
                    {players.map((p) => (
                      <option key={p.steamId} value={p.steamId}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="surface-button" onClick={() => hide([])}>
                  All columns
                </button>
                <button
                  className="surface-button"
                  onClick={() => hide(scoreboardStats.filter((c) => !coreStats.includes(c.id)).map((c) => c.id))}
                >
                  Core stats
                </button>
                {matchColumns.map((c) => (
                  <label key={c.id}>
                    <input
                      type="checkbox"
                      disabled={columns.length === 1 && columns[0] === c}
                      checked={!hidden.includes(c.id)}
                      onChange={(e) =>
                        hide(e.target.checked ? hidden.filter((x) => x !== c.id) : [...hidden, c.id])
                      }
                    />
                    {c.name ?? c.label}
                  </label>
                ))}
              </div>
            </details>
          </div>
          {!loading && !error && (results.length > 0 || outcome) && (
            <div className="result-split" role="group" aria-label="Filter by result">
              {Object.entries({ "": "All", Win: "Wins", Draw: "Draws", Loss: "Losses" }).map(([key, label]) => {
                const count = key ? results.filter((r) => r === key).length : results.length;
                if (key === "Draw" && !count && outcome !== key) return null;
                return (
                  <button
                    key={key}
                    data-result={key}
                    aria-pressed={outcome === key}
                    onClick={() => updateFilters({ outcome: outcome === key ? "" : key })}
                  >
                    {label} <b>{count}</b>
                    <i aria-hidden="true" style={{ width: (100 * count) / Math.max(1, results.length) + "%" }} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        {!compact && visibleMatches.length > 0 && (
          <div className="mx-caption">
            <h2>
              <b>///</b> Match history
            </h2>
            <small>★&emsp;Squad best&emsp;&emsp;/&emsp;&emsp;Newest first</small>
          </div>
        )}
        {!loading && !error && filtered && (
          <div className="matches__count">
            <span role="status">
              Showing {visibleMatches.length} of {matches.length} recent matches
            </span>
            <button type="button" className="surface-button" onClick={() => updateFilters(defaultMatchFilters)}>
              Clear filters
            </button>
          </div>
        )}
        {loading && (
          <p className="matches__state" role="status">
            Loading recent matches…
          </p>
        )}
        {error && (
          <div className="matches__state">
            <p role="status">Match history is temporarily unavailable.</p>
            <button className="surface-button" type="button" onClick={retry}>
              Retry matches
            </button>
          </div>
        )}
        {!loading && !error && visibleMatches.length > 0 && (
          <>
            <div className="matches__list">
              {visibleMatches.slice(0, filtered || compact ? undefined : limit).map((match) => {
                const session = sessions.get(match.id);
                return (
                  <Fragment key={match.id}>
                    <div
                      key={match.id}
                      id={"card-" + match.id}
                      tabIndex={-1}
                      data-match-id={match.id}
                      className={compact ? "fixture-block" : "mx-block"}
                      onClick={(event) => openReview(event, match.id)}
                    >
                      {compact && (
                        <MatchStrip
                          match={match}
                          expanded={expanded === match.id}
                          compact={compact}
                          toggle={() => expand(expanded === match.id ? "" : match.id)}
                        />
                      )}
                      {expanded === match.id && <MatchSpotlight match={match} />}
                      {(!compact || expanded === match.id) && (
                        <>
                          {board(
                            match,
                            session && (
                              <h2 className="match-day game-session">
                                {day(match)}
                                <span>
                                  {session.count} {filtered ? "shown" : session.count === 1 ? "game" : "games"}
                                </span>
                                <b>{session.record.Win}W</b>
                                <b>{session.record.Loss}L</b>
                                {session.record.Draw > 0 && <span>{session.record.Draw}D</span>}
                                {session.record.Unknown > 0 ? (
                                  <span>{session.record.Unknown} pending</span>
                                ) : (
                                  <small>
                                    {session.margin > 0 ? "+" : ""}
                                    {session.margin} rounds
                                  </small>
                                )}
                                <a href={sessionLink(match.id)} aria-label="Session report">
                                  {compact ? "Report" : "Session report"} ↗
                                </a>
                              </h2>
                            ),
                          )}
                        </>
                      )}
                    </div>
                  </Fragment>
                );
              })}
            </div>
          </>
        )}
        {!loading && !error && visibleMatches.length === 0 && (
          <p className="matches__state" role="status">
            {badge === "Upset" && archive.loading
              ? "Checking prior games…"
              : badge === "Upset" && archive.error
                ? "Odds are unavailable. Clear the story filter to see all games."
                : matches.length
                  ? "No matches fit those filters."
                  : "No recent team matches found."}
          </p>
        )}
        {!filtered && !compact && visibleMatches.length > limit && (
          <button className="surface-button mx-more" onClick={() => setLimit(limit + 5)}>
            Show next {Math.min(5, visibleMatches.length - limit)}&emsp;↓
          </button>
        )}
        <div className="mx-bottom">
          <a className="nupix-brand" href="#home">
            <img src="/nupix-icon.webp" alt="" />
            Nupix
          </a>
          <a className="matches__credit" href="https://leetify.com/">
            Data provided by Leetify
          </a>
        </div>
      </div>
    </section>
  );
}

export default Matches;
