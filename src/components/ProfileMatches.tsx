import { useState } from "react";
import type { PlayerReport } from "../../server/application/playerService";
import { publishedReview } from "../replay/published";
import {
  formatCsRating,
  formatDate,
  formatGameMode,
  formatLeetifyRating,
  formatMapName,
  formatMetric,
  formatRatingChange,
} from "../data/match-format";

type Match = PlayerReport["detailedMatches"][number];
type PlayerStats = Match["stats"];
function MatchBreakdown({ stats, matchId }: { stats: PlayerStats; matchId: string }) {
  const metrics = [
    { label: "Trade opportunities", value: stats.trade_kill_opportunities },
    { label: "Trade attempts", value: stats.trade_kill_attempts },
    { label: "Trade kills", value: stats.trade_kills_succeed },
    { label: "Flash assists", value: stats.flash_assist },
    { label: "Avg. utility value on death", value: stats.utility_on_death_avg, prefix: "$" },
    { label: "Damage per round", value: stats.dpr, digits: 1 },
  ];

  return (
    <div className="profile-match__breakdown">
      <dl>
        {metrics.map(({ label, value, prefix = "", digits = 0 }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{typeof value === "number" && Number.isFinite(value) ? prefix + value.toFixed(digits) : "—"}</dd>
          </div>
        ))}
      </dl>
      <div className="profile-match__links">
        {publishedReview(matchId) && <a href={`#review-${matchId}`}>Review match on Nupix</a>}
        <a href={`https://leetify.com/app/match-details/${encodeURIComponent(matchId)}`}>View on Leetify</a>
      </div>
    </div>
  );
}

function MatchCard({ match }: { match: Match }) {
  const { stats, result, playerScore, opponentScore, ratingData } = match;
  return (
    <article className="profile-match" key={match.id}>
      <div className="profile-match__top">
        <div className="profile-match__badges">
          <span className={`profile-match__result profile-match__result--${result.toLowerCase()}`}>{result}</span>

          <span className="profile-match__mode">{formatGameMode(match.data_source)}</span>
        </div>

        <span className="profile-match__date">{formatDate(match.finished_at)}</span>
      </div>

      <div className="profile-match__main">
        <div>
          <span>MAP</span>

          <h4>{formatMapName(match.map_name)}</h4>
        </div>

        <div className="profile-match__score">
          {playerScore === null || opponentScore === null ? (
            "—"
          ) : (
            <>
              {playerScore}
              <small>:</small>
              {opponentScore}
            </>
          )}
        </div>
      </div>

      <div className="profile-match__numbers">
        <div>
          <span>K</span>

          <strong>{stats.total_kills}</strong>
        </div>

        <div>
          <span>D</span>

          <strong>{stats.total_deaths}</strong>
        </div>

        <div>
          <span>A</span>

          <strong>{stats.total_assists}</strong>
        </div>

        <div>
          <span>K/D</span>

          <strong>{formatMetric(stats.kd_ratio, 2)}</strong>
        </div>

        <div>
          <span>LEETIFY</span>

          <strong
            className={
              typeof stats.leetify_rating === "number"
                ? stats.leetify_rating >= 0
                  ? "player-profile__positive"
                  : "player-profile__negative"
                : undefined
            }
          >
            {formatLeetifyRating(stats.leetify_rating)}
          </strong>
        </div>
      </div>

      <MatchBreakdown stats={stats} matchId={match.id} />

      {match.data_source === "matchmaking" && ratingData && (
        <div className="profile-match__rating">
          <div>
            <span>CS RATING</span>

            <strong>
              {ratingData.before !== null ? `${formatCsRating(ratingData.before)} → ` : ""}

              {formatCsRating(ratingData.after)}
            </strong>
          </div>

          <span
            className={`profile-match__rating-change ${
              ratingData.change === null
                ? ""
                : ratingData.change >= 0
                  ? "profile-match__rating-change--positive"
                  : "profile-match__rating-change--negative"
            }`}
          >
            {formatRatingChange(ratingData.change)}
          </span>
        </div>
      )}
    </article>
  );
}

export default function ProfileMatches({
  steamId,
  detailedMatches,
}: {
  steamId: string;
  detailedMatches: Match[];
}) {
  const [showMatches, setShowMatches] = useState(false);
  const matchesPanelId = "player-profile-matches-" + steamId;
  return (
    <div className="player-profile__matches-section">
      <button
        type="button"
        className={`player-profile__matches-toggle ${showMatches ? "player-profile__matches-toggle--open" : ""}`}
        aria-expanded={showMatches}
        aria-controls={matchesPanelId}
        onClick={() => setShowMatches((current) => !current)}
      >
        <div className="player-profile__matches-toggle-copy">
          <span className="player-profile__matches-toggle-label">RECENT MATCHES</span>

          <strong>{detailedMatches.length} MATCHES</strong>
        </div>

        <div className="player-profile__matches-toggle-action">
          <span>{showMatches ? "HIDE MATCHES" : "SHOW MATCHES"}</span>

          <span className="player-profile__matches-toggle-arrow" aria-hidden="true">
            ↓
          </span>
        </div>
      </button>

      {showMatches && (
        <div id={matchesPanelId} className="player-profile__matches-panel">
          <div className="player-profile__matches">
            {detailedMatches.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
