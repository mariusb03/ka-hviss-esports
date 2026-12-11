import {
  useEffect,
  useMemo,
  useState,
} from "react";

import type { Player } from "../data/players";
import { summarizePlayerMaps } from "../data/player-maps";
import { publishedReview } from "../replay/published";

import "./PlayerProfile.css";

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
  total_damage?: number | null;
  rounds_count?: number | null;
  dpr?: number;
  trade_kill_opportunities?: number | null;
  trade_kill_attempts?: number | null;
  trade_kills_succeed?: number | null;
  flash_assist?: number | null;
  utility_on_death_avg?: number | null;
};

type Match = {
  id: string;
  finished_at: string;
  data_source: string;
  map_name: string;

  team_scores: TeamScore[];
  stats: PlayerStats[];
};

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
            <dd>{typeof value === "number" && Number.isFinite(value)
              ? prefix + value.toFixed(digits)
              : "—"}</dd>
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

type ProfileRecentMatch = {
  id: string;
  finished_at: string;

  data_source: string;
  outcome: "win" | "loss" | "tie";

  rank: number;
  rank_type: number;

  map_name: string;

  leetify_rating: number;

  score: [number, number];
};

type Profile = {
  name: string;
  steam64_id: string;

  ranks: {
    leetify: number | null;
    premier: number | null;
    faceit: number | null;
    faceit_elo: number | null;
  };

  rating?: {
    aim?: number | null;
    positioning?: number | null;
    utility?: number | null;
  };

  stats?: {
    accuracy_head?: number | null;
    reaction_time_ms?: number | null;
    spray_accuracy?: number | null;
  };

  recent_matches: ProfileRecentMatch[];
};

type PlayerApiResponse = {
  profile: Profile;
  matches: Match[];
};

type PlayerProfileProps = {
  player: Player;
};

type RatingChange = {
  value: number | null;
  available: boolean;
};

function formatMapName(
  mapName: string,
) {
  return mapName
    .replace("de_", "")
    .replace("cs_", "")
    .toUpperCase();
}

function formatGameMode(
  dataSource: string,
) {
  switch (dataSource) {
    case "matchmaking":
      return "PREMIER";

    case "matchmaking_competitive":
      return "COMPETITIVE";

    case "matchmaking_wingman":
      return "WINGMAN";

    default:
      return dataSource
        .replaceAll("_", " ")
        .toUpperCase();
  }
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat(
    "no-NO",
    {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    },
  ).format(new Date(date));
}

function formatRating(
  rating: number | null,
) {
  if (rating === null || !Number.isFinite(rating)) return "—";
  const value = rating * 100;

  return `${
    value > 0 ? "+" : ""
  }${value.toFixed(1)}`;
}

function formatMetric(value?: number | null, digits = 1, suffix = "") {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) + suffix : "—";
}

function formatCsRating(
  rating: number | null | undefined,
) {
  if (
    rating === null ||
    rating === undefined
  ) {
    return "—";
  }

  return rating.toLocaleString("en-US");
}

function formatChange(
  value: number | null,
) {
  if (value === null) {
    return "—";
  }

  if (value > 0) {
    return `+${value.toLocaleString(
      "en-US",
    )}`;
  }

  return value.toLocaleString("en-US");
}

function getPlayerStats(
  match: Match,
  steamId: string,
) {
  return match.stats.find(
    (stats) =>
      stats.steam64_id === steamId,
  );
}

function getMatchResult(
  match: Match,
  steamId: string,
) {
  const stats = getPlayerStats(
    match,
    steamId,
  );

  if (!stats) {
    return {
      result: "DRAW",
      playerScore: 0,
      opponentScore: 0,
    };
  }

  const playerTeam =
    match.team_scores.find(
      (team) =>
        team.team_number ===
        stats.initial_team_number,
    );

  const opponentTeam =
    match.team_scores.find(
      (team) =>
        team.team_number !==
        stats.initial_team_number,
    );

  const playerScore =
    playerTeam?.score ?? 0;

  const opponentScore =
    opponentTeam?.score ?? 0;

  return {
    result:
      playerScore > opponentScore
        ? "WIN"
        : playerScore < opponentScore
          ? "LOSS"
          : "DRAW",

    playerScore,
    opponentScore,
  };
}

function getRatingChange(
  history: ProfileRecentMatch[],
  currentRating: number | null,
  days: number,
): RatingChange {
  if (
    currentRating === null ||
    history.length === 0
  ) {
    return {
      value: null,
      available: false,
    };
  }

  const premierHistory = history
    .filter(
      (match) =>
        match.rank_type === 11 &&
        match.rank > 0,
    )
    .sort(
      (a, b) =>
        new Date(a.finished_at).getTime() -
        new Date(b.finished_at).getTime(),
    );

  if (premierHistory.length === 0) {
    return {
      value: null,
      available: false,
    };
  }

  const cutoff =
    Date.now() -
    days * 24 * 60 * 60 * 1000;

  const beforeCutoff =
    premierHistory.filter(
      (match) =>
        new Date(
          match.finished_at,
        ).getTime() <= cutoff,
    );

  const baseline =
    beforeCutoff[
      beforeCutoff.length - 1
    ];

  if (!baseline) {
    return {
      value: null,
      available: false,
    };
  }

  return {
    value:
      currentRating - baseline.rank,

    available: true,
  };
}

function PlayerProfile({
  player,
}: PlayerProfileProps) {
  const [data, setData] =
    useState<PlayerApiResponse | null>(
      null,
    );

  const [loading, setLoading] =
    useState(true);

  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);

  const [
    showMatches,
    setShowMatches,
  ] = useState(false);

  useEffect(() => {
    const controller =
      new AbortController();

    async function loadPlayer() {
      setLoading(true);
      setError("");

      try {
        const response =
          await fetch(
            `/api/player?steamId=${player.steamId}`,
            {
              signal:
                controller.signal,
            },
          );

        if (!response.ok) {
          throw new Error(
            response.status === 429 ? "Leetify is busy. Give it a moment, then try again." : "Player stats couldn’t be loaded.",
          );
        }

        const result =
          (await response.json()) as PlayerApiResponse;

        setData(result);
      } catch (error) {
        if (
          error instanceof DOMException &&
          error.name === "AbortError"
        ) {
          return;
        }

        console.error(error);

        setError(error instanceof Error ? error.message : "Player stats couldn’t be loaded.");
      } finally {
        if (
          !controller.signal.aborted
        ) {
          setLoading(false);
        }
      }
    }

    loadPlayer();

    return () =>
      controller.abort();
  }, [player.steamId, request]);

  const detailedMatches = useMemo(() => (data?.matches ?? [])
    .filter(match => getPlayerStats(match, player.steamId))
    .sort((a, b) => Date.parse(b.finished_at) - Date.parse(a.finished_at))
    .slice(0, 10), [data, player.steamId]);
  const mapPerformance = useMemo(() =>
    summarizePlayerMaps(data?.matches ?? [], player.steamId), [data, player.steamId]);

  const premierHistory = useMemo(
    () =>
      (
        data?.profile
          .recent_matches ?? []
      )
        .filter(
          (match) =>
            match.rank_type === 11 &&
            match.rank > 0,
        )
        .sort(
          (a, b) =>
            new Date(
              b.finished_at,
            ).getTime() -
            new Date(
              a.finished_at,
            ).getTime(),
        ),
    [data],
  );

  const ratingChangeByMatch =
    useMemo(() => {
      const changes =
        new Map<
          string,
          {
            before: number | null;
            after: number;
            change: number | null;
          }
        >();

      premierHistory.forEach(
        (match, index) => {
          const olderMatch =
            premierHistory[index + 1];

          changes.set(match.id, {
            after: match.rank,

            before:
              olderMatch?.rank ?? null,

            change: olderMatch
              ? match.rank -
                olderMatch.rank
              : null,
          });
        },
      );

      return changes;
    }, [premierHistory]);

  const currentRating =
    data?.profile.ranks
      ?.premier ?? null;

  const change24h = useMemo(
    () =>
      getRatingChange(
        data?.profile
          .recent_matches ?? [],
        currentRating,
        1,
      ),
    [data, currentRating],
  );

  const change7d = useMemo(
    () =>
      getRatingChange(
        data?.profile
          .recent_matches ?? [],
        currentRating,
        7,
      ),
    [data, currentRating],
  );

  const change30d = useMemo(
    () =>
      getRatingChange(
        data?.profile
          .recent_matches ?? [],
        currentRating,
        30,
      ),
    [data, currentRating],
  );

  const peakRating = useMemo(() => {
    const ratings =
      premierHistory.map(
        (match) => match.rank,
      );

    if (
      currentRating !== null
    ) {
      ratings.push(currentRating);
    }

    if (ratings.length === 0) {
      return null;
    }

    return Math.max(...ratings);
  }, [
    premierHistory,
    currentRating,
  ]);

  const summary = useMemo(() => {
    let kills = 0;
    let deaths = 0;
    let headshots = 0;

    let ratingTotal = 0;
    let ratingCount = 0;

    let damageTotal = 0;
    let damageCount = 0;

    for (
      const match of
      detailedMatches
    ) {
      const stats =
        getPlayerStats(
          match,
          player.steamId,
        );

      if (!stats) {
        continue;
      }

      kills +=
        stats.total_kills;

      deaths +=
        stats.total_deaths;

      headshots +=
        stats.total_hs_kills;

      if (typeof stats.leetify_rating === "number" && Number.isFinite(stats.leetify_rating)) {
        ratingTotal += stats.leetify_rating;
        ratingCount += 1;
      }

      if (
        typeof stats.dpr === "number" && Number.isFinite(stats.dpr)
      ) {
        damageTotal +=
          stats.dpr;

        damageCount += 1;
      }
    }

    return {
      kd:
        deaths > 0
          ? kills / deaths
          : null,

      hsPercentage:
        kills > 0
          ? (headshots /
              kills) *
            100
          : null,

      leetifyRating:
        ratingCount > 0
          ? ratingTotal /
            ratingCount
          : null,

      damagePerRound:
        damageCount > 0
          ? damageTotal /
            damageCount
          : null,
    };
  }, [
    detailedMatches,
    player.steamId,
  ]);

  const matchesPanelId =
    `player-profile-matches-${player.steamId}`;

  return (
    <div className="player-profile">
      <div className="player-profile__top">
        <div className="player-profile__identity">
          <div className="player-profile__image">
            <img
              src={player.image}
              alt=""
            />
          </div>

          <div className="player-profile__title">
            <h1>{player.name}</h1>
            <p>Player report</p>
          </div>
        </div>

        <a className="back-link" href={`https://steamcommunity.com/profiles/${player.steamId}/`}>Steam profile ↗</a>
      </div>

      {loading && (
        <div className="player-profile__state">
          <span>
            LOADING PLAYER DATA
          </span>

          <p>
            Loading match stats from Leetify…
          </p>
        </div>
      )}

      {error && (
        <div className="player-profile__state">
          <span>
            PROFILE UNAVAILABLE
          </span>

          <p role="status">{error}</p>
          <button type="button" className="surface-button" onClick={() => setRequest(value => value + 1)}>Retry player stats</button>
        </div>
      )}

      {!loading &&
        !error &&
        data && (
          <>
            <div className="cs-rating">
              <div className="cs-rating__main">
                <span>
                  CURRENT CS RATING
                </span>

                <strong>
                  {formatCsRating(
                    currentRating,
                  )}
                </strong>

                <p>
                  PREMIER
                </p>
              </div>

              <div className="cs-rating__changes">
                <RatingChangeCard
                  label="24 HOURS"
                  change={
                    change24h
                  }
                />

                <RatingChangeCard
                  label="7 DAYS"
                  change={
                    change7d
                  }
                />

                <RatingChangeCard
                  label="30 DAYS"
                  change={
                    change30d
                  }
                />

                <div className="cs-rating__change">
                  <span>
                    RECENT PEAK
                  </span>

                  <strong>
                    {formatCsRating(
                      peakRating,
                    )}
                  </strong>
                </div>
              </div>
            </div>

            <section className="player-report-section" aria-labelledby="recent-form-title">
              <h2 id="recent-form-title">Recent form</h2>
              <p>{detailedMatches.length ? `Latest ${detailedMatches.length} detailed matches across game modes.` : "No detailed matches available."}</p>
              <dl className="report-metrics">
                <div><dt>K/D</dt><dd>{formatMetric(summary.kd, 2)}</dd></div>
                <div><dt>Headshot kills</dt><dd>{formatMetric(summary.hsPercentage, 0, "%")}</dd></div>
                <div><dt>Average Leetify</dt><dd>{formatRating(summary.leetifyRating)}</dd></div>
                <div><dt>Avg. match ADR</dt><dd>{formatMetric(summary.damagePerRound)}</dd></div>
              </dl>
            </section>

            <section className="player-report-section" aria-labelledby="profile-skills-title">
              <h2 id="profile-skills-title">Leetify profile skills</h2>
              <dl className="report-metrics report-metrics--skills">
                <div><dt>Aim</dt><dd>{formatMetric(data.profile.rating?.aim)}</dd></div>
                <div><dt>Positioning</dt><dd>{formatMetric(data.profile.rating?.positioning)}</dd></div>
                <div><dt>Utility</dt><dd>{formatMetric(data.profile.rating?.utility)}</dd></div>
                <div><dt>Reaction time</dt><dd>{formatMetric(data.profile.stats?.reaction_time_ms, 0, " ms")}</dd></div>
                <div><dt>Head accuracy</dt><dd>{formatMetric(data.profile.stats?.accuracy_head, 1, "%")}</dd></div>
                <div><dt>Spray accuracy</dt><dd>{formatMetric(data.profile.stats?.spray_accuracy, 1, "%")}</dd></div>
              </dl>
            </section>

            <section className="player-report-section" aria-labelledby="map-performance-title">
              <h2 id="map-performance-title">Premier map performance</h2>
              <p>{mapPerformance.size ? `Latest ${mapPerformance.size} Premier matches with a complete score.` : "No scored Premier matches available."}</p>
              {mapPerformance.size > 0 && <div className="scoreboard-scroll" tabIndex={0} role="region" aria-label="Premier map stats">
                <table className="scoreboard player-map-table">
                  <thead><tr><th scope="col">Map</th><th scope="col">Played</th><th scope="col">W / D / L</th>
                    <th scope="col">K/D</th><th scope="col">ADR</th><th scope="col">Avg. Leetify</th></tr></thead>
                  <tbody>
                    {mapPerformance.rows.map(map => <tr key={map.name}>
                      <th scope="row">{formatMapName(map.name)}</th><td>{map.games}</td><td>{map.wins} / {map.draws} / {map.losses}</td>
                      <td>{formatMetric(map.kd, 2)}</td><td>{formatMetric(map.adr)}</td><td>{formatRating(map.leetify)}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>}
            </section>

            <div className="player-profile__matches-section">
              <button
                type="button"
                className={`player-profile__matches-toggle ${
                  showMatches
                    ? "player-profile__matches-toggle--open"
                    : ""
                }`}
                aria-expanded={
                  showMatches
                }
                aria-controls={
                  matchesPanelId
                }
                onClick={() =>
                  setShowMatches(
                    (current) =>
                      !current,
                  )
                }
              >
                <div className="player-profile__matches-toggle-copy">
                  <span className="player-profile__matches-toggle-label">
                    RECENT MATCHES
                  </span>

                  <strong>
                    {
                      detailedMatches.length
                    }{" "}
                    MATCHES
                  </strong>
                </div>

                <div className="player-profile__matches-toggle-action">
                  <span>
                    {showMatches
                      ? "HIDE MATCHES"
                      : "SHOW MATCHES"}
                  </span>

                  <span
                    className="player-profile__matches-toggle-arrow"
                    aria-hidden="true"
                  >
                    ↓
                  </span>
                </div>
              </button>

              {showMatches && (
                <div
                  id={
                    matchesPanelId
                  }
                  className="player-profile__matches-panel"
                >
                  <div className="player-profile__matches">
                    {detailedMatches.map(
                      (match) => {
                        const stats =
                          getPlayerStats(
                            match,
                            player.steamId,
                          );

                        if (!stats) {
                          return null;
                        }

                        const {
                          result,
                          playerScore,
                          opponentScore,
                        } =
                          getMatchResult(
                            match,
                            player.steamId,
                          );

                        const ratingData =
                          ratingChangeByMatch.get(
                            match.id,
                          );

                        return (
                          <article
                            className="profile-match"
                            key={
                              match.id
                            }
                          >
                            <div className="profile-match__top">
                              <div className="profile-match__badges">
                                <span
                                  className={`profile-match__result profile-match__result--${result.toLowerCase()}`}
                                >
                                  {
                                    result
                                  }
                                </span>

                                <span className="profile-match__mode">
                                  {formatGameMode(
                                    match.data_source,
                                  )}
                                </span>
                              </div>

                              <span className="profile-match__date">
                                {formatDate(
                                  match.finished_at,
                                )}
                              </span>
                            </div>

                            <div className="profile-match__main">
                              <div>
                                <span>
                                  MAP
                                </span>

                                <h4>
                                  {formatMapName(
                                    match.map_name,
                                  )}
                                </h4>
                              </div>

                              <div className="profile-match__score">
                                {
                                  playerScore
                                }

                                <small>
                                  :
                                </small>

                                {
                                  opponentScore
                                }
                              </div>
                            </div>

                            <div className="profile-match__numbers">
                              <div>
                                <span>
                                  K
                                </span>

                                <strong>
                                  {
                                    stats.total_kills
                                  }
                                </strong>
                              </div>

                              <div>
                                <span>
                                  D
                                </span>

                                <strong>
                                  {
                                    stats.total_deaths
                                  }
                                </strong>
                              </div>

                              <div>
                                <span>
                                  A
                                </span>

                                <strong>
                                  {
                                    stats.total_assists
                                  }
                                </strong>
                              </div>

                              <div>
                                <span>
                                  K/D
                                </span>

                                <strong>
                                  {formatMetric(stats.kd_ratio, 2)}
                                </strong>
                              </div>

                              <div>
                                <span>
                                  LEETIFY
                                </span>

                                <strong
                                  className={
                                    typeof stats.leetify_rating === "number"
                                      ? stats.leetify_rating >= 0 ? "player-profile__positive" : "player-profile__negative"
                                      : undefined
                                  }
                                >
                                  {formatRating(
                                    stats.leetify_rating,
                                  )}
                                </strong>
                              </div>
                            </div>

                            <MatchBreakdown stats={stats} matchId={match.id} />

                            {match.data_source ===
                              "matchmaking" &&
                              ratingData && (
                                <div className="profile-match__rating">
                                  <div>
                                    <span>
                                      CS
                                      RATING
                                    </span>

                                    <strong>
                                      {ratingData.before !==
                                      null
                                        ? `${formatCsRating(
                                            ratingData.before,
                                          )} → `
                                        : ""}

                                      {formatCsRating(
                                        ratingData.after,
                                      )}
                                    </strong>
                                  </div>

                                  <span
                                    className={`profile-match__rating-change ${
                                      ratingData.change ===
                                      null
                                        ? ""
                                        : ratingData.change >=
                                            0
                                          ? "profile-match__rating-change--positive"
                                          : "profile-match__rating-change--negative"
                                    }`}
                                  >
                                    {formatChange(
                                      ratingData.change,
                                    )}
                                  </span>
                                </div>
                              )}
                          </article>
                        );
                      },
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="player-profile__credit">
              DATA PROVIDED BY
              LEETIFY
            </div>
          </>
        )}
    </div>
  );
}

function RatingChangeCard({
  label,
  change,
}: {
  label: string;
  change: RatingChange;
}) {
  return (
    <div className="cs-rating__change">
      <span>{label}</span>

      <strong
        className={
          change.value === null
            ? ""
            : change.value >= 0
              ? "player-profile__positive"
              : "player-profile__negative"
        }
      >
        {change.available
          ? formatChange(
              change.value,
            )
          : "—"}
      </strong>
    </div>
  );
}

export default PlayerProfile;
