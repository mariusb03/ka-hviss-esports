import { useEffect, useState } from "react";

import { formatDate, formatGameMode, formatMapName } from "../data/match-format";
import { matchTeams, rememberRecentMatches, rosterIds, teamPlayers, type TeamMatch } from "../data/team-match";
import { publishedReview } from "../replay/published";
import { replayVideos } from "../replay/videos";
import { canRecordHighlight, isReverseClip } from "../replay/video-format";
import { MoreMatchStats } from "./MoreMatchStats";
import MatchScoreboard from "./MatchScoreboard";
import MatchShareCode from "./MatchShareCode";
import { players } from "../data/players";

import "./Matches.css";

const defaultFilters = { map: "", roster: "", outcome: "", replaysOnly: false };
// Keep the list filters while its review and player routes are mounted.
let lastFilters = defaultFilters;

function MatchCard({ match }: { match: TeamMatch }) {
  const { main: side, opponent, outcome } = matchTeams(match);
  const teammates = teamPlayers(match, side?.team_number);
  const score = side && opponent ? `${side.score}–${opponent.score}` : "—";
  const map = formatMapName(match.map_name);
  const hasReview = publishedReview(match.id);
  const clips = replayVideos(match.id);
  const reverseCount = clips.filter(isReverseClip).length;
  const clipCount = clips.length - reverseCount;
  return (
    <article className="match-row" aria-labelledby={`match-${match.id}`}>
      <div className="match-row__info">
        <div className="match-row__meta">
          <span className={`match-result match-result--${outcome.toLowerCase()}`}>{outcome}</span>
          <span>{formatGameMode(match.data_source)}</span>
        </div>
        <h3 id={`match-${match.id}`}>{map} <strong>{score}</strong></h3>
        <time dateTime={match.finished_at}>{formatDate(match.finished_at)}</time>
        <div className="match-row__actions">
          <a className="nupix-action" href={`#review-${match.id}`}>Review match <span aria-hidden="true">→</span></a>
          {!hasReview && <span className="nupix-muted">Replay pending</span>}
          {clipCount > 0 && <a href={`#review-${match.id}/highlights`}>Match highlights ({clipCount})</a>}
          {reverseCount > 0 && <a href={`#review-${match.id}/highlights/reverse`}>Reverse highlights ({reverseCount})</a>}
          {canRecordHighlight(match.finished_at) && match.data_source.startsWith("matchmaking") && <a
            href={`nupix-record-match://${match.id}`}
            aria-label={`Record highlights for ${map}, ${score}, ${formatDate(match.finished_at)}`}>
            Record highlights
          </a>}
          <a href={`https://leetify.com/app/match-details/${match.id}/overview`}>View on Leetify ↗</a>
          {match.data_source.startsWith("matchmaking") && <MatchShareCode matchId={match.id} matchLabel={`${map}, ${score}, ${formatDate(match.finished_at)}`} />}
        </div>
      </div>
      <MatchScoreboard players={teammates} map={map} rosterIds={rosterIds} />
      <MoreMatchStats players={teammates} matchId={match.id} map={map} />
    </article>
  );
}

function Matches() {
  const [matches, setMatches] = useState<TeamMatch[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(false);
  const [filters, setFilters] = useState(lastFilters);
  const [request, setRequest] = useState(0);
  const { map, roster, outcome, replaysOnly } = filters;
  const filtered = Boolean(map || roster || outcome || replaysOnly);
  const availableMaps = [...new Set(matches.map(match => match.map_name).concat(map ? [map] : []))].sort();
  const availablePlayers = players.filter(player => player.steamId === roster ||
    matches.some(match => match.stats.some(stats => stats.steam64_id === player.steamId)));
  const visibleMatches = matches.filter(match => (!map || match.map_name === map) &&
    (!roster || match.stats.some(player => player.steam64_id === roster)) &&
    (!outcome || matchTeams(match).outcome === outcome) &&
    (!replaysOnly || publishedReview(match.id)));

  function updateFilters(changes: Partial<typeof defaultFilters>) {
    lastFilters = { ...filters, ...changes };
    setFilters(lastFilters);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function loadMatches() {
      try {
        const response = await fetch("/api/matches?limit=18", { signal: controller.signal });

        if (!response.ok) {
          throw new Error("Could not load matches");
        }

        const data: TeamMatch[] = await response.json();
        if (!controller.signal.aborted) {
          rememberRecentMatches(data);
          setMatches(data);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);

        setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadMatches();
    return () => controller.abort();
  }, [request]);

  return (
    <section className="matches" id="match-list" aria-labelledby="matches-title" tabIndex={-1}>
      <div className="matches__header">
        <div>
          <h2 id="matches-title">Recent matches</h2>
          <p className="nupix-muted">Team games with at least two Nupix players.</p>
        </div>
        <div className="matches__filters">
          {!loading && !error && matches.length > 0 && <>
            <label>Map <select value={map} onChange={event => updateFilters({ map: event.target.value })}>
              <option value="">All maps</option>
              {availableMaps.map(name => <option value={name} key={name}>{formatMapName(name)}</option>)}
            </select></label>
            <label>Player <select value={roster} onChange={event => updateFilters({ roster: event.target.value })}>
              <option value="">All players</option>
              {availablePlayers.map(player => <option key={player.steamId} value={player.steamId}>{player.name}</option>)}
            </select></label>
            <label>Result <select value={outcome} onChange={event => updateFilters({ outcome: event.target.value })}>
              <option value="">All results</option>
              <option value="Win">Wins</option><option value="Loss">Losses</option><option value="Draw">Draws</option>
            </select></label>
            <label><input type="checkbox" checked={replaysOnly} onChange={event => updateFilters({ replaysOnly: event.target.checked })} /> Replays only</label>
            {filtered && <button className="surface-button" type="button" onClick={() => updateFilters(defaultFilters)}>Clear filters</button>}
          </>}
          <a href="#import" className="back-link">Import demo</a>
        </div>
      </div>
      {!loading && !error && filtered && visibleMatches.length > 0 &&
        <p className="matches__count" role="status">Showing {visibleMatches.length} of {matches.length} recent matches</p>}
      {loading && <p className="matches__state" role="status">Loading recent matches…</p>}
      {error && <div className="matches__state"><p role="status">Match history is temporarily unavailable.</p>
        <button className="surface-button" type="button" onClick={() => {
          setLoading(true);
          setError(false);
          setRequest(value => value + 1);
        }}>Retry matches</button></div>}
      {!loading && !error && visibleMatches.length > 0 && (
        <div className="matches__list">
          {visibleMatches.map(match => <MatchCard key={match.id} match={match} />)}
        </div>
      )}
      {!loading && !error && visibleMatches.length === 0 && <p className="matches__state" role="status">
        {matches.length ? "No matches fit those filters." : "No recent team matches found."}
      </p>}
      <a className="matches__credit" href="https://leetify.com/">Data provided by Leetify</a>
    </section>
  );
}

export default Matches;
