import { sessionLink } from "../data/sessions";
import HistoryNotice from "./HistoryNotice";
import { uniquePlayerRows } from "../../shared/players";
import { Fragment, useMemo } from "react";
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

import "./Matches.css";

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
      'a,button,summary,input,select,textarea,label,dialog,[role="button"],[contenteditable],.match-row__actions',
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
}: {
  match: TeamMatch;
  columns: typeof scoreboardStats;
  pinned: string;
  badges: string[];
  prediction: ReturnType<typeof forecast> | undefined;
}) {
  const { main: side, score } = matchSummary(match);
  const teammates = (
    side ? teamPlayers(match, side.team_number) : match.stats.filter((row) => rosterIds.has(row.steam64_id))
  ).map((p) => ({
    ...p,
    competition: lookupReplayRow(p, competition[match.id]),
  }));
  const map = formatMapName(match.map_name);
  return (
    <article className="match-row" aria-label={`${map} ${score} scoreboard`}>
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
        <details className="game-actions">
          <summary>Match tools</summary>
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
        </details>
      </div>
      <MatchScoreboard
        playerLink={(p) => "#review-" + match.id + "/stats?player=" + encodeURIComponent(p.steam64_id)}
        pinned={pinned}
        columns={columns}
        players={teammates}
        map={map}
        rosterIds={rosterIds}
      />
      <MoreMatchStats players={teammates} matchId={match.id} map={map} />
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
  const [compact, setCompact] = usePreference("nupix:compact-matches", false, isFlag);
  const [pinned, pin] = usePreference("nupix:pin", "", (v): v is string => typeof v === "string");
  const [hidden, hide] = usePreference<string[]>(
    "nupix:columns",
    [],
    (v): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string"),
  );
  const columns = matchColumns.filter((c) => !hidden.includes(c.id));
  const sessions = sessionHeaders(matches, visibleMatches);
  const day = (match: TeamMatch) =>
    new Date(match.finished_at).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      weekday: "short",
      timeZone: "Europe/Oslo",
    });
  const board = (match: TeamMatch) => (
    <MatchCard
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
      data-compact={compact}
      id="match-list"
      aria-labelledby="matches-title"
      tabIndex={-1}
    >
      {archive.data && <HistoryNotice coverage={archive.data.coverage} retry={archive.retry} />}
      <div className="matches__header">
        <div>
          <h1 id="matches-title">Recent matches</h1>
        </div>
        <details className="display-tools" open={Boolean(filtersInitiallyOpen)}>
          <summary>
            Filters & tools · {visibleMatches.length} {visibleMatches.length === 1 ? "match" : "matches"}
          </summary>
          <p className="nupix-muted">Team games with at least two Nupix players.</p>
          <div className="matches__filters">
            {!loading && !error && matches.length > 0 && (
              <>
                <label>
                  Map{" "}
                  <select value={map} onChange={(event) => updateFilters({ map: event.target.value })}>
                    <option value="">All maps</option>
                    {availableMaps.map((name) => (
                      <option value={name} key={name}>
                        {formatMapName(name)}
                      </option>
                    ))}
                  </select>
                </label>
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
            <summary>How are odds estimated?</summary>Based on the last 40 decisive games in this mode ending over
            24 hours earlier. Same-map games count twice. Four wins and four losses anchor small samples at 50%.
            Requires five games. Draws and opponent strength are excluded.
          </details>
        </details>
      </div>
      <div className="match-bar">
        <input
          type="search"
          aria-label="Search matches"
          placeholder="Map or player"
          value={query}
          onChange={(e) => updateFilters({ query: e.target.value })}
        />
        <select aria-label="Match story" value={badge} onChange={(e) => updateFilters({ badge: e.target.value })}>
          <option value="">All stories</option>
          {tags.map((tag) => (
            <option key={tag}>{tag}</option>
          ))}
        </select>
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
                  onChange={(e) => hide(e.target.checked ? hidden.filter((x) => x !== c.id) : [...hidden, c.id])}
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
            {visibleMatches.map((match) => {
              const session = sessions.get(match.id);
              return (
                <Fragment key={match.id}>
                  {session && (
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
                  )}
                  <div
                    key={match.id}
                    data-match-id={match.id}
                    className="fixture-block"
                    onClick={(event) => openReview(event, match.id)}
                  >
                    <MatchStrip
                      match={match}
                      expanded={expanded === match.id}
                      compact={compact}
                      toggle={() => expand(expanded === match.id ? "" : match.id)}
                    />
                    {expanded === match.id && <MatchSpotlight match={match} />}
                    {(!compact || expanded === match.id) && (
                      <>
                        <MatchPulse match={match} />
                        {board(match)}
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
      <a className="matches__credit" href="https://leetify.com/">
        Data provided by Leetify
      </a>
    </section>
  );
}

export default Matches;
