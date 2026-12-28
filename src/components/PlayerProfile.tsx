import { equippedBadge } from "../features/arcade";
import { nextRound } from "../features/stories";
import ScrollRow from "./ScrollRow";
import Cabinet from "./Cabinet";
import { portrait } from "../data/stage";
import type { PlayerReport } from "../../server/application/playerService";
import { HttpError } from "../data/http";
import { usePlayerQuery } from "../features/players/player-query";
import ProfileMatches from "./ProfileMatches";
import { players, type Player } from "../data/players";
import {
  formatCsRating,
  formatLeetifyRating,
  formatMapName,
  formatMetric,
  formatRatingChange,
} from "../data/match-format";
import PlayerHighlights from "./PlayerHighlights";

import "./PlayerProfile.css";

type RatingChange = PlayerReport["changes"][number];

export default function PlayerProfile({ player }: { player: Player }) {
  const badge = equippedBadge(player.steamId);
  const { data, loading, error, retry } = usePlayerQuery(player.steamId, "report");
  return (
    <div
      className="player-profile"
      style={
        {
          "--personal": ["#97e7ff", "#ffbb77", "#b4f4bb", "#e1abff", "#ff9890", "#6be6d7", "#a0baff", "#ffe38e"][
            players.findIndex((p) => p.steamId === player.steamId)
          ],
        } as React.CSSProperties
      }
    >
      <div className="player-profile__top">
        <div className="player-profile__identity">
          <div className="player-profile__image">
            <img
              {...portrait(player)}
              style={{ ...portrait(player).style, viewTransitionName: "athlete-" + player.steamId }}
              alt=""
            />
          </div>

          <div className="player-profile__title">
            <h1>{player.name}</h1>
            {badge && (
              <a className="player-pin" href={"#hub?tab=arcade&film=" + player.steamId}>
                ★ {badge}
              </a>
            )}
            <p>NUPIX / {player.number} · Player report</p>
          </div>
        </div>

        <a className="back-link" href={`https://steamcommunity.com/profiles/${player.steamId}/`}>
          Steam profile ↗
        </a>
      </div>

      {data && (
        <ScrollRow as="nav" subject="player sections" aria-label="Player sections" className="profile-jump">
          {[
            ["Recent form", "recent-form-title"],
            ["Skills", "profile-skills-title"],
            ["Maps", "map-performance-title"],
            ["Matches", "recent-games"],
            ["Clips", "top-clips"],
            ["Career", "career-report"],
          ].map(([label, id]) => (
            <button
              key={id}
              onClick={() => {
                const heading = document.getElementById(id);
                if (heading) {
                  if (heading instanceof HTMLDetailsElement) heading.open = true;
                  heading.tabIndex = -1;
                  heading.focus({ preventScroll: true });
                  heading.scrollIntoView({ block: "start" });
                }
              }}
            >
              {label}
            </button>
          ))}
        </ScrollRow>
      )}
      {loading && (
        <div className="player-profile__state">
          <span>LOADING PLAYER DATA</span>

          <p>Loading match stats from Leetify…</p>
        </div>
      )}

      {error && (
        <div className="player-profile__state">
          <span>PROFILE UNAVAILABLE</span>

          <p role="status">
            {error instanceof HttpError && error.status === 429
              ? "Leetify is busy. Give it a moment, then try again."
              : "Player stats couldn’t be loaded."}
          </p>
          <button type="button" className="surface-button" onClick={retry}>
            Retry player stats
          </button>
        </div>
      )}
      {data && <Report data={data} steamId={player.steamId} />}
      <details id="top-clips" className="more-section">
        <summary>Player highlights</summary>
        <PlayerHighlights player={player.name} />
      </details>
      {data && (
        <details className="more-section" id="career-report">
          <summary>Career, coaching and awards</summary>
          <Cabinet data={data} id={player.steamId} />
        </details>
      )}
    </div>
  );
}
function Report({ data, steamId }: { data: PlayerReport; steamId: string }) {
  const {
    currentRating,
    peakRating,
    changes: [change24h, change7d, change30d],
    summary,
    mapPerformance,
    detailedMatches,
  } = data;
  const latest = detailedMatches[0];
  const recent = detailedMatches.slice(0, 5);
  const changes = (
    [
      ["dpr", "ADR"],
      ["total_kills", "Kills"],
      ["flash_assist", "Flash assists"],
      ["trade_kills_succeed", "Trade kills"],
    ] as const
  ).flatMap(([key, label]) => {
    const value = latest?.stats[key];
    const prior = recent.slice(1).flatMap((m) => m.stats[key] ?? []);
    if (value == null || prior.length < 3) return [];
    const mean = prior.reduce((a, b) => a + b, 0) / prior.length;
    return [{ label, delta: value - mean, relative: (value - mean) / Math.max(mean, 1), n: prior.length }];
  });
  const best = changes.sort((a, b) => b.relative - a.relative)[0];
  const tip = latest && nextRound(latest.stats);
  return (
    <>
      {recent.length > 0 && (
        <div className="form-tape" aria-label="Recent matches by damage per round">
          <strong>
            {best
              ? best.label +
                " " +
                (best.delta > 0 ? "+" : "") +
                best.delta.toFixed(1) +
                " vs prior " +
                best.n +
                " games"
              : "Recent form · " + recent.length + " games"}
            <small> · ADR by match</small>
          </strong>
          {recent
            .slice()
            .reverse()
            .map((m) => (
              <a key={m.id} href={"#review-" + m.id} title={formatMapName(m.map_name)}>
                {formatMapName(m.map_name)} <b>{formatMetric(m.stats.dpr)}</b>
              </a>
            ))}
        </div>
      )}
      {tip && (
        <p className="round-tip">
          <b>Next round · {formatMapName(latest.map_name)}</b> {tip}
        </p>
      )}
      <div className="cs-rating">
        <div className="cs-rating__main">
          <span>CURRENT CS RATING</span>

          <strong>{formatCsRating(currentRating)}</strong>

          <p>PREMIER</p>
        </div>

        <div className="cs-rating__changes">
          <RatingChangeCard label="24 HOURS" change={change24h} />

          <RatingChangeCard label="7 DAYS" change={change7d} />

          <RatingChangeCard label="30 DAYS" change={change30d} />

          <div className="cs-rating__change">
            <span>RECENT PEAK</span>

            <strong>{formatCsRating(peakRating)}</strong>
          </div>
        </div>
      </div>

      <section className="player-report-section" aria-labelledby="recent-form-title">
        <h2 id="recent-form-title">Recent form</h2>
        <p>
          {detailedMatches.length
            ? `Latest ${detailedMatches.length} detailed matches across game modes.`
            : "No detailed matches available."}
        </p>
        <dl className="report-metrics">
          <div>
            <dt>K/D</dt>
            <dd>{formatMetric(summary.kd, 2)}</dd>
          </div>
          <div>
            <dt>Headshot kills</dt>
            <dd>{formatMetric(summary.hsPercentage, 0, "%")}</dd>
          </div>
          <div>
            <dt>Average Leetify</dt>
            <dd>{formatLeetifyRating(summary.leetifyRating)}</dd>
          </div>
          <div>
            <dt>Avg. match ADR</dt>
            <dd>{formatMetric(summary.damagePerRound)}</dd>
          </div>
        </dl>
      </section>

      <section className="player-report-section" aria-labelledby="profile-skills-title">
        <h2 id="profile-skills-title">Leetify profile skills</h2>
        <dl className="report-metrics report-metrics--skills">
          <div>
            <dt>Aim</dt>
            <dd>{formatMetric(data.profile.rating?.aim)}</dd>
          </div>
          <div>
            <dt>Positioning</dt>
            <dd>{formatMetric(data.profile.rating?.positioning)}</dd>
          </div>
          <div>
            <dt>Utility</dt>
            <dd>{formatMetric(data.profile.rating?.utility)}</dd>
          </div>
          <div>
            <dt>Reaction time</dt>
            <dd>{formatMetric(data.profile.stats?.reaction_time_ms, 0, " ms")}</dd>
          </div>
          <div>
            <dt>Head accuracy</dt>
            <dd>{formatMetric(data.profile.stats?.accuracy_head, 1, "%")}</dd>
          </div>
          <div>
            <dt>Spray accuracy</dt>
            <dd>{formatMetric(data.profile.stats?.spray_accuracy, 1, "%")}</dd>
          </div>
        </dl>
      </section>

      <section className="player-report-section" aria-labelledby="map-performance-title">
        <h2 id="map-performance-title">Premier map performance</h2>
        <p>
          {mapPerformance.size
            ? `Latest ${mapPerformance.size} Premier matches with a complete score.`
            : "No scored Premier matches available."}
        </p>
        {mapPerformance.size > 0 && (
          <ScrollRow
            subject="scoreboard"
            className="scoreboard-scroll"
            tabIndex={0}
            role="region"
            aria-label="Premier map stats"
          >
            <table className="scoreboard player-map-table">
              <thead>
                <tr>
                  <th scope="col">Map</th>
                  <th scope="col">Played</th>
                  <th scope="col">W / D / L</th>
                  <th scope="col">K/D</th>
                  <th scope="col">ADR</th>
                  <th scope="col">Avg. Leetify</th>
                </tr>
              </thead>
              <tbody>
                {mapPerformance.rows.map((map) => (
                  <tr key={map.name}>
                    <th scope="row">{formatMapName(map.name)}</th>
                    <td>{map.games}</td>
                    <td>
                      {map.wins} / {map.draws} / {map.losses}
                    </td>
                    <td>{formatMetric(map.kd, 2)}</td>
                    <td>{formatMetric(map.adr)}</td>
                    <td>{formatLeetifyRating(map.leetify)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRow>
        )}
      </section>

      <div id="recent-games">
        <ProfileMatches steamId={steamId} detailedMatches={detailedMatches} />
      </div>
      <div className="player-profile__credit">DATA PROVIDED BY LEETIFY</div>
    </>
  );
}
function RatingChangeCard({ label, change }: { label: string; change: RatingChange }) {
  return (
    <div className="cs-rating__change">
      <span>{label}</span>

      <strong
        className={
          change.value === null ? "" : change.value >= 0 ? "player-profile__positive" : "player-profile__negative"
        }
      >
        {change.available ? formatRatingChange(change.value) : "—"}
      </strong>
    </div>
  );
}
