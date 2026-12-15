import competition from "virtual:nupix-replay-competition";
import { lookupReplayRow } from "../data/extra-match-stats";
import { MatchSpotlight, MatchStrip } from "./MatchSpotlight";
import type { MatchFeed } from "../data/feeds";
import { useState } from "react";

import { formatDate, formatGameMode, formatMapName } from "../data/match-format";
import { matchSummary, matchTeams, rosterIds, teamPlayers, type TeamMatch } from "../data/team-match";
import { publishedReview } from "../replay/published";
import { canRecordHighlight } from "../replay/video-format";
import { MoreMatchStats } from "./MoreMatchStats";
import MatchAvailability from "./MatchAvailability";
import MatchScoreboard from "./MatchScoreboard";
import MatchShareCode from "./MatchShareCode";
import { players } from "../data/players";

import "./Matches.css";

const defaultFilters = { map: "", roster: "", outcome: "", replaysOnly: false };
// Keep the list filters while its review and player routes are mounted.
let lastFilters = defaultFilters;

function MatchCard({ match }: { match: TeamMatch }) {
  const { main: side, score, outcome } = matchSummary(match);
  const teammates = teamPlayers(match, side?.team_number).map((p) => ({
    ...p,
    competition: lookupReplayRow(p, competition[match.id]),
  }));
  const map = formatMapName(match.map_name);
  return (
    <article className="match-row" aria-labelledby={`match-${match.id}`}>
      <div className="match-row__info">
        <div className="match-row__meta">
          <span className={`match-result match-result--${outcome.toLowerCase()}`}>{outcome}</span>
          <span>{formatGameMode(match.data_source)}</span>
        </div>
        <h2 id={`match-${match.id}`}>
          {map} <strong>{score}</strong>
        </h2>
        <time dateTime={match.finished_at}>{formatDate(match.finished_at)}</time>
        <MatchAvailability compact id={match.id} mode={match.data_source} finishedAt={match.finished_at} />
        <div className="match-row__actions">
          <a className="nupix-action" href={`#review-${match.id}`}>
            Review match <span aria-hidden="true">→</span>
          </a>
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
            <MatchShareCode matchId={match.id} matchLabel={`${map}, ${score}, ${formatDate(match.finished_at)}`} />
          )}
        </div>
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
  const [filtersInitiallyOpen] = useState(() => Object.values(lastFilters).some(Boolean));
  const [filters, setFilters] = useState(lastFilters);
  const { map, roster, outcome, replaysOnly } = filters;
  const filtered = Boolean(map || roster || outcome || replaysOnly);
  const availableMaps = [
    ...new Set(
      matches
        .map((match) => match.map_name)
        .filter(Boolean)
        .concat(map ? [map] : []),
    ),
  ].sort();
  const availablePlayers = players.filter(
    (player) =>
      player.steamId === roster ||
      matches.some((match) => match.stats.some((stats) => stats.steam64_id === player.steamId)),
  );
  const visibleMatches = matches.filter(
    (match) =>
      (!map || match.map_name === map) &&
      (!roster || match.stats.some((player) => player.steam64_id === roster)) &&
      (!outcome || matchTeams(match).outcome === outcome) &&
      (!replaysOnly || publishedReview(match.id)),
  );

  function updateFilters(changes: Partial<typeof defaultFilters>) {
    lastFilters = { ...filters, ...changes };
    setFilters(lastFilters);
  }

  return (
    <section
      ref={focusList ? focusMatchList : undefined}
      className="matches"
      id="match-list"
      aria-labelledby="matches-title"
      tabIndex={-1}
    >
      {!loading && !error && !filtered && visibleMatches[0] && (
        <div className="featured-game">
          <MatchSpotlight key={visibleMatches[0].id} match={visibleMatches[0]} />
          <details>
            <summary>Featured match · Scoreboard &amp; match tools</summary>
            <MatchCard match={visibleMatches[0]} />
          </details>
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
                  <button className="surface-button" type="button" onClick={() => updateFilters(defaultFilters)}>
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
        <div className="matches__list">
          {visibleMatches.slice(filtered ? 0 : 1).map((match) => (
            <div key={match.id} className="fixture-block">
              <MatchStrip match={match} />
              <details>
                <summary>Scoreboard &amp; match tools</summary>
                <MatchCard match={match} />
              </details>
            </div>
          ))}
        </div>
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
