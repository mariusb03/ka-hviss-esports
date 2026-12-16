import { forecast } from "../features/matches";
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
}: {
  match: TeamMatch;
  prediction: ReturnType<typeof forecast> | undefined;
}) {
  const { main: side, score } = matchSummary(match);
  const teammates = teamPlayers(match, side?.team_number).map((p) => ({
    ...p,
    competition: lookupReplayRow(p, competition[match.id]),
  }));
  const map = formatMapName(match.map_name);
  return (
    <article className="match-row" aria-label={`${map} ${score} scoreboard`}>
      <div className="match-row__info">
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
      <MatchScoreboard players={teammates} map={map} rosterIds={rosterIds} />
      <MoreMatchStats players={teammates} matchId={match.id} map={map} />
    </article>
  );
}

function focusMatchList(list: HTMLElement | null) {
  list?.scrollIntoView({ block: "start", behavior: "instant" });
  list?.focus({ preventScroll: true });
}

function Matches({ feed, focusList }: { feed: MatchFeed; focusList: boolean }) {
  const { data: matches = [], loading, error, retry } = feed;
  const {
    archive,
    filtersInitiallyOpen,
    updateFilters,
    map,
    roster,
    outcome,
    replaysOnly,
    filtered,
    availableMaps,
    availablePlayers,
    visibleMatches,
  } = useMatchBrowser(matches);
  const board = (match: TeamMatch) => (
    <MatchCard
      match={match}
      prediction={archive.data ? forecast(archive.data.matches, match) : archive.error ? null : undefined}
    />
  );
  return (
    <section
      ref={focusList ? focusMatchList : undefined}
      className="matches"
      id="match-list"
      aria-labelledby="matches-title"
      tabIndex={-1}
    >
      {!loading && !error && !filtered && visibleMatches[0] && (
        <div
          data-match-id={visibleMatches[0].id}
          className="featured-game"
          onClick={(event) => openReview(event, visibleMatches[0].id)}
        >
          <MatchSpotlight key={visibleMatches[0].id} match={visibleMatches[0]} />
          {board(visibleMatches[0])}
        </div>
      )}
      <div className="matches__header">
        <div>
          <h1 id="matches-title">Recent matches</h1>
          <a href="#hub?tab=replays">Replay coverage →</a>
          <p className="nupix-muted">Team games with at least two Nupix players.</p>
        </div>
        <details className="display-tools" open={Boolean(filtersInitiallyOpen)}>
          <summary>Filters & tools · {visibleMatches.length} matches</summary>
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
                {filtered && (
                  <button
                    className="surface-button"
                    type="button"
                    onClick={() => updateFilters(defaultMatchFilters)}
                  >
                    Clear filters
                  </button>
                )}
              </>
            )}
            <a href="#map-prep" className="back-link">
              Map prep
            </a>
            <a href="#import" className="back-link">
              Import demo
            </a>
          </div>
        </details>
      </div>
      {!loading && !error && filtered && visibleMatches.length > 0 && (
        <p className="matches__count" role="status">
          Showing {visibleMatches.length} of {matches.length} recent matches
        </p>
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
          <details className="forecast-help">
            <summary>How are odds estimated?</summary>Based on the last 40 decisive games in this mode ending over
            24 hours earlier. Same-map games count twice. Four wins and four losses anchor small samples at 50%.
            Requires five games. Draws and opponent strength are excluded.
          </details>
          <div className="matches__list">
            {visibleMatches.slice(filtered ? 0 : 1).map((match) => (
              <div
                key={match.id}
                data-match-id={match.id}
                className="fixture-block"
                onClick={(event) => openReview(event, match.id)}
              >
                <MatchStrip match={match} />
                {board(match)}
              </div>
            ))}
          </div>
        </>
      )}
      {!loading && !error && visibleMatches.length === 0 && (
        <p className="matches__state" role="status">
          {matches.length ? "No matches fit those filters." : "No recent team matches found."}
        </p>
      )}
      <a className="matches__credit" href="https://leetify.com/">
        Data provided by Leetify
      </a>
    </section>
  );
}

export default Matches;
