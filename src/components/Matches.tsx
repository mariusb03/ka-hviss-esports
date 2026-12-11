import { useEffect, useState } from "react";

import { players } from "../data/players";
import { publishedReview } from "../replay/published";
import { replayVideos } from "../replay/videos";

import "./Matches.css";

const PLAYER_IDS = new Set(players.map((player) => player.steamId));

type TeamScore = {
  team_number: number;
  score: number;
};

type PlayerStats = {
  steam64_id: string;
  name: string;

  initial_team_number: number;

  total_kills: number;
  total_deaths: number;
  total_assists: number;
  total_hs_kills: number;

  kd_ratio: number;
  leetify_rating: number | null;
  dpr?: number | null;
  profile_aim_rating?: number | null;
  profile_utility_rating?: number | null;

  cs_rating_before?: number | null;
  cs_rating_after?: number | null;
  cs_rating_change?: number | null;
};

type Match = {
  id: string;

  finished_at: string;
  data_source: string;
  map_name: string;

  team_scores: TeamScore[];
  stats: PlayerStats[];
};

function formatMapName(mapName: string) {
  return mapName.replace("de_", "").replace("cs_", "").toUpperCase();
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("no-NO", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

function formatGameMode(dataSource: string) {
  switch (dataSource) {
    case "matchmaking":
      return "PREMIER";

    case "matchmaking_competitive":
      return "COMPETITIVE";

    case "matchmaking_wingman":
      return "WINGMAN";

    default:
      return dataSource.replaceAll("_", " ").toUpperCase();
  }
}

function formatLeetifyRating(rating: number | null) {
  if (typeof rating !== "number" || !Number.isFinite(rating)) return "—";
  const value = rating * 100;

  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

function formatCsRating(rating: number | null | undefined) {
  if (rating === null || rating === undefined) {
    return "—";
  }

  return rating.toLocaleString("en-US");
}

function formatRatingChange(change: number | null | undefined) {
  if (change === null || change === undefined) {
    return "—";
  }

  if (change > 0) {
    return `+${change.toLocaleString("en-US")}`;
  }

  return change.toLocaleString("en-US");
}

function formatStat(value: number | null | undefined, digits: number) {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "—";
}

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
  const clipCount = replayVideos(match.id).length;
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
          {hasReview && clipCount > 0 && <a href={`#review-${match.id}/highlights`}>Match highlights ({clipCount})</a>}
          <a href={`https://leetify.com/app/match-details/${match.id}/overview`}>View on Leetify ↗</a>
        </div>
      </div>
      <div className="scoreboard-scroll" tabIndex={0} role="region" aria-label={`${map} team scoreboard`}>
        <table className="scoreboard match-scoreboard">
          <caption className="sr-only">{map} team scoreboard</caption>
          <thead><tr><th scope="col">Player</th><th scope="col">K / D / A</th>
            <th scope="col">CS Rating</th><th scope="col">Change</th><th scope="col">Leetify</th>
            <th scope="col">K/D</th><th scope="col">ADR</th><th scope="col">Aim <small>Profile</small></th>
            <th scope="col">Utility <small>Profile</small></th></tr></thead>
          <tbody>
            {teammates.map(player => {
              const isRoster = PLAYER_IDS.has(player.steam64_id);
              const change = player.cs_rating_change;
              const rating = player.leetify_rating;
              return <tr key={player.steam64_id}>
                <th scope="row">{player.name}{isRoster && <span className="roster-tag">Nupix</span>}</th>
                <td>{player.total_kills} / {player.total_deaths} / {player.total_assists}</td>
                <td>{formatCsRating(player.cs_rating_after)}</td>
                <td className={change == null || change === 0 ? "" : change > 0 ? "stat-up" : "stat-down"}>{formatRatingChange(change)}</td>
                <td className={rating == null || rating === 0 ? "" : rating > 0 ? "stat-up" : "stat-down"}>{formatLeetifyRating(rating)}</td>
                <td>{formatStat(player.kd_ratio, 2)}</td><td>{formatStat(player.dpr, 1)}</td>
                <td>{formatStat(player.profile_aim_rating, 1)}</td><td>{formatStat(player.profile_utility_rating, 1)}</td>
              </tr>;
            })}
            {teammates.length === 0 && <tr><td colSpan={9}>Team stats unavailable for this game.</td></tr>}
          </tbody>
        </table>
      </div>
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
        const response = await fetch("/api/matches", { signal: controller.signal });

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
      <p className="matches__note">Aim and Utility are current Leetify profile scores for Nupix players. The scoreboard shows teammates available in the match feed.</p>
      <a className="matches__credit" href="https://leetify.com/">Data provided by Leetify</a>
    </section>
  );
}

export default Matches;
