import { useEffect, useState } from "react";
import competitionByMatch from "virtual:nupix-replay-competition";

import { lookupReplayRow } from "../data/extra-match-stats";
import { players } from "../data/players";
import type { MatchInfo } from "../data/match-info";
import { formatDate, formatGameMode, formatMapName } from "../data/match-format";
import type { ScoreboardPlayer } from "../data/match-scoreboard";
import { publishedReview } from "../replay/published";
import { replayVideos } from "../replay/videos";
import { canRecordHighlight, isReverseClip } from "../replay/video-format";
import { MoreMatchStats } from "./MoreMatchStats";
import MatchScoreboard from "./MatchScoreboard";

import "./Matches.css";

const PLAYER_IDS = new Set(players.map((player) => player.steamId));

type Match = MatchInfo<ScoreboardPlayer>;

function MatchCard({ match }: { match: Match }) {
  const roster = match.stats.filter(player => PLAYER_IDS.has(player.steam64_id));
  // Pick the side with the most Nupix players when roster members played against each other.
  const side = [...match.team_scores].sort((a, b) =>
    roster.filter(player => player.initial_team_number === b.team_number).length -
    roster.filter(player => player.initial_team_number === a.team_number).length
  )[0];
  const opponent = match.team_scores.find(team => team.team_number !== side?.team_number);
  const teammates = match.stats.filter(player => player.initial_team_number === side?.team_number)
    .sort((a, b) => Number(PLAYER_IDS.has(b.steam64_id)) - Number(PLAYER_IDS.has(a.steam64_id)) ||
      (b.leetify_rating ?? -Infinity) - (a.leetify_rating ?? -Infinity));
  const score = side && opponent ? `${side.score}–${opponent.score}` : "—";
  const outcome = !side || !opponent ? "Unknown" : side.score > opponent.score ? "Win" : side.score < opponent.score ? "Loss" : "Draw";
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
          {hasReview
            ? <a className="nupix-action" href={`#review-${match.id}`}>Review match <span aria-hidden="true">→</span></a>
            : <span className="nupix-muted">Replay pending</span>}
          {clipCount > 0 && <a href={`#review-${match.id}/highlights`}>Match highlights ({clipCount})</a>}
          {reverseCount > 0 && <a href={`#review-${match.id}/highlights/reverse`}>Reverse highlights ({reverseCount})</a>}
          {canRecordHighlight(match.finished_at) && match.data_source.startsWith("matchmaking") && <a
            href={`nupix-record-match://${match.id}`}
            aria-label={`Record highlights for ${map}, ${score}, ${formatDate(match.finished_at)}`}>
            Record highlights
          </a>}
          <a href={`https://leetify.com/app/match-details/${match.id}/overview`}>View on Leetify ↗</a>
        </div>
      </div>
      <MatchScoreboard players={teammates.map(player => ({
        ...player, competition: lookupReplayRow(player, competitionByMatch[match.id]),
      }))} map={map} rosterIds={PLAYER_IDS} />
      <MoreMatchStats players={teammates} matchId={match.id} map={map} />
    </article>
  );
}

function Matches() {
  const [matches, setMatches] = useState<Match[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(false);
  const [replaysOnly, setReplaysOnly] = useState(false);
  const [map, setMap] = useState("");
  const [request, setRequest] = useState(0);
  const availableMaps = [...new Set(matches.map(match => match.map_name))].sort();
  const visibleMatches = matches.filter(match => (!map || match.map_name === map) &&
    (!replaysOnly || publishedReview(match.id)));

  useEffect(() => {
    const controller = new AbortController();
    async function loadMatches() {
      try {
        const response = await fetch("/api/matches?limit=18", { signal: controller.signal });

        if (!response.ok) {
          throw new Error("Could not load matches");
        }

        const data = await response.json();

        if (!controller.signal.aborted) setMatches(data);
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
            <label>Map <select value={map} onChange={event => setMap(event.target.value)}>
              <option value="">All maps</option>
              {availableMaps.map(name => <option value={name} key={name}>{formatMapName(name)}</option>)}
            </select></label>
            <label><input type="checkbox" checked={replaysOnly} onChange={event => setReplaysOnly(event.target.checked)} /> Replays only</label>
          </>}
          <a href="#import" className="back-link">Import demo</a>
        </div>
      </div>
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
