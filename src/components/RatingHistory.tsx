import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

import { players as roster } from "../data/players";
import type { RatingPlayer, RatingPoint } from "../data/premier";
import { premierChanges } from "../data/shared-matches";

import "./RatingHistory.css";

type ApiResponse = {
  players: RatingPlayer[];
};

type Period = "7D" | "30D" | "ALL";

type TooltipPoint = {
  playerName: string;
  steamId: string;
  color: string;

  point: RatingPoint;

  x: number;
  y: number;

  change: number | null;
};

type ChartPoint = RatingPoint & {
  x: number;
  y: number;
  change: number | null;
};

type ChartSeries = {
  player: RatingPlayer;
  color: string;
  points: ChartPoint[];
  path: string;
};

const LINE_COLORS = [
  "var(--accent)",
  "#89dba9",
  "#f690a1",
  "var(--color-warning)",
  "#c5adf7",
  "#f79d70",
  "#81aafa",
];

const HOVER_DISTANCE = 26;

function getCutoff(period: Period) {
  const now = Date.now();

  if (period === "7D") {
    return (
      now -
      7 * 24 * 60 * 60 * 1000
    );
  }

  if (period === "30D") {
    return (
      now -
      30 * 24 * 60 * 60 * 1000
    );
  }

  return null;
}

function formatRating(
  rating: number,
) {
  return rating.toLocaleString(
    "en-US",
  );
}

function formatAxisRating(
  rating: number,
) {
  return `${Math.round(
    rating / 1000,
  )}K`;
}

function formatDate(
  timestamp: number,
) {
  return new Intl.DateTimeFormat(
    "en",
    {
      day: "2-digit",
      month: "short",
      timeZone: "Europe/Oslo",
    },
  )
    .format(new Date(timestamp))
    .toUpperCase();
}

function formatTooltipDate(
  date: string,
) {
  return new Intl.DateTimeFormat(
    "en",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "Europe/Oslo",
    },
  )
    .format(new Date(date))
    .toUpperCase();
}

function formatRatingChange(
  change: number | null,
) {
  if (change === null) {
    return "—";
  }

  if (change > 0) {
    return `+${change.toLocaleString(
      "en-US",
    )}`;
  }

  return change.toLocaleString(
    "en-US",
  );
}

function getOutcomeLabel(
  outcome: string,
) {
  const value =
    outcome.toLowerCase();

  if (
    value === "win" ||
    value === "won"
  ) {
    return "WIN";
  }

  if (
    value === "loss" ||
    value === "lost"
  ) {
    return "LOSS";
  }

  if (
    value === "draw" ||
    value === "tie"
  ) {
    return "DRAW";
  }

  return outcome.toUpperCase();
}

function getPlayerColor(
  steamId: string,
) {
  const rosterIndex =
    roster.findIndex(
      (player) =>
        player.steamId === steamId,
    );

  if (rosterIndex < 0) {
    return LINE_COLORS[0];
  }

  return LINE_COLORS[
    rosterIndex %
      LINE_COLORS.length
  ];
}

function RatingHistory({ comparison, pending = false }: { comparison?: RatingPlayer[]; pending?: boolean }) {
  const comparing = comparison !== undefined;
  const chartContainer = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(1000);
  const [teamData, setData] =
    useState<RatingPlayer[]>([]);

  const [teamLoading, setLoading] =
    useState(true);

  const [error, setError] =
    useState(false);
  const [attempt, setAttempt] = useState(0);

  const data = comparison ?? teamData;
  const loading = comparing ? pending : teamLoading;

  const [period, setPeriod] =
    useState<Period>("30D");

  const [
    selectedPlayer,
    setSelectedPlayer,
  ] = useState("ALL");

  const [
    hoveredPoint,
    setHoveredPoint,
  ] =
    useState<TooltipPoint | null>(
      null,
    );

  const [
    pinnedPoint,
    setPinnedPoint,
  ] =
    useState<TooltipPoint | null>(
      null,
    );

  useEffect(() => {
    if (comparing) return;
    const controller = new AbortController();
    async function loadRatings() {
      try {
        const response =
          await fetch(
            "/api/ratings",
            { signal: controller.signal },
          );

        if (!response.ok) {
          throw new Error(
            "Could not load rating history",
          );
        }

        const result =
          (await response.json()) as ApiResponse;

        if (!controller.signal.aborted) setData(result.players);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(error);

        setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadRatings();
    return () => controller.abort();
  }, [comparing, attempt]);

  useEffect(() => {
    if (!comparing || !chartContainer.current) return;
    const observer = new ResizeObserver(([entry]) => setChartWidth(Math.floor(entry.contentRect.width)));
    observer.observe(chartContainer.current);
    return () => observer.disconnect();
  }, [comparing]);

  function handlePlayerFilter(
    steamId: string,
  ) {
    setSelectedPlayer(steamId);
    setHoveredPoint(null);
    setPinnedPoint(null);
  }

  function handlePeriodChange(
    newPeriod: Period,
  ) {
    setPeriod(newPeriod);
    setHoveredPoint(null);
    setPinnedPoint(null);
  }

  const visiblePlayers =
    useMemo(() => {
      const cutoff =
        getCutoff(period);

      return data
        .filter(
          (player) =>
            selectedPlayer ===
              "ALL" ||
            player.steamId ===
              selectedPlayer,
        )
        .map((player) => ({
          ...player,

          history:
            cutoff === null
              ? player.history
              : player.history.filter(
                  (point) =>
                    new Date(
                      point.date,
                    ).getTime() >=
                    cutoff,
                ),
        }))
        .filter(
          (player) =>
            player.history.length >
            0,
        );
    }, [
      data,
      period,
      selectedPlayer,
    ]);

  const graph = useMemo(() => {
    const allPoints =
      visiblePlayers.flatMap(
        (player) =>
          player.history.map(
            (point) => ({
              ...point,

              timestamp:
                new Date(
                  point.date,
                ).getTime(),
            }),
          ),
      );

    if (allPoints.length === 0) {
      return null;
    }

    const minTime = Math.min(
      ...allPoints.map(
        (point) =>
          point.timestamp,
      ),
    );

    const maxTime = Math.max(
      ...allPoints.map(
        (point) =>
          point.timestamp,
      ),
    );

    const ratings =
      allPoints.map(
        (point) =>
          point.rating,
      );

    const rawMin =
      Math.min(...ratings);

    const rawMax =
      Math.max(...ratings);

    const padding = Math.max(
      (rawMax - rawMin) * 0.15,
      500,
    );

    const minRating =
      Math.floor(
        (rawMin - padding) /
          500,
      ) * 500;

    const maxRating =
      Math.ceil(
        (rawMax + padding) /
          500,
      ) * 500;

    return {
      minTime,
      maxTime,
      minRating,
      maxRating,
    };
  }, [visiblePlayers]);

  const width = comparing ? Math.max(245, Math.min(1000, chartWidth - 18)) : 1000;
  const compact = width < 550;
  const height = compact ? 280 : 440;

  const paddingLeft = compact ? 39 : 72;
  const paddingRight = compact ? 14 : 28;
  const paddingTop = 30;
  const paddingBottom = 52;

  function getX(
    timestamp: number,
  ) {
    if (!graph) {
      return paddingLeft;
    }

    if (
      graph.maxTime ===
      graph.minTime
    ) {
      return width / 2;
    }

    const ratio =
      (timestamp -
        graph.minTime) /
      (graph.maxTime -
        graph.minTime);

    return (
      paddingLeft +
      ratio *
        (width -
          paddingLeft -
          paddingRight)
    );
  }

  function getY(
    rating: number,
  ) {
    if (!graph) {
      return height / 2;
    }

    const range =
      graph.maxRating -
        graph.minRating ||
      1;

    const ratio =
      (rating -
        graph.minRating) /
      range;

    return (
      paddingTop +
      (1 - ratio) *
        (height -
          paddingTop -
          paddingBottom)
    );
  }

  const yTicks =
    useMemo(() => {
      if (!graph) {
        return [];
      }

      return Array.from(
        { length: 5 },
        (_, index) => {
          const ratio =
            index / 4;

          return (
            graph.maxRating -
            ratio *
              (graph.maxRating -
                graph.minRating)
          );
        },
      );
    }, [graph]);

  const xTicks =
    useMemo(() => {
      if (!graph) {
        return [];
      }

      const count = compact ? 3 : 4;
      return Array.from(
        { length: count },
        (_, index) => {
          const ratio =
            index / (count - 1);

          return (
            graph.minTime +
            ratio *
              (graph.maxTime -
                graph.minTime)
          );
        },
      );
    }, [graph, compact]);

  function seriesColor(steamId: string) {
    const index = comparison?.findIndex(player => player.steamId === steamId) ?? -1;
    return index < 0 ? getPlayerColor(steamId) : `var(--comparison-player-${index + 1})`;
  }

  const chartSeries: ChartSeries[] =
    visiblePlayers.map((player) => {
      const color =
        seriesColor(
          player.steamId,
        );

      const changes = premierChanges(data.find(row => row.steamId === player.steamId)?.history ?? []);
      const points =
        player.history.map(
          (point) => {
            return {
              ...point,

              x: getX(
                new Date(
                  point.date,
                ).getTime(),
              ),

              y: getY(
                point.rating,
              ),

              change: changes.get(point.id) ?? null,
            };
          },
        );

      const path =
        points
          .map(
            (
              point,
              index,
            ) =>
              `${
                index === 0
                  ? "M"
                  : "L"
              } ${point.x} ${point.y}`,
          )
          .join(" ");

      return {
        player,
        color,
        points,
        path,
      };
    });

  const interactionPoints:
    TooltipPoint[] =
    chartSeries.flatMap(
      (series) =>
        series.points.map(
          (point) => ({
            playerName:
              series.player.name,

            steamId:
              series.player.steamId,

            color:
              series.color,

            point,

            x:
              point.x,

            y:
              point.y,

            change:
              point.change,
          }),
        ),
    );

  const activeTooltip =
    pinnedPoint ??
    hoveredPoint;

  function getSvgCoordinates(
    event: ReactPointerEvent<SVGRectElement>,
  ) {
    const svg =
      event.currentTarget
        .ownerSVGElement;

    if (!svg) {
      return null;
    }

    const rect =
      svg.getBoundingClientRect();

    if (
      rect.width === 0 ||
      rect.height === 0
    ) {
      return null;
    }

    return {
      x:
        ((event.clientX -
          rect.left) /
          rect.width) *
        width,

      y:
        ((event.clientY -
          rect.top) /
          rect.height) *
        height,
    };
  }

  function findNearestPoint(
    x: number,
    y: number,
  ) {
    let nearest:
      TooltipPoint | null =
      null;

    let nearestDistance =
      Number.POSITIVE_INFINITY;

    for (
      const point of
      interactionPoints
    ) {
      const dx =
        point.x - x;

      const dy =
        point.y - y;

      const distance =
        Math.hypot(
          dx,
          dy,
        );

      if (
        distance <
        nearestDistance
      ) {
        nearestDistance =
          distance;

        nearest =
          point;
      }
    }

    if (
      nearestDistance >
      HOVER_DISTANCE
    ) {
      return null;
    }

    return nearest;
  }

  function handleChartPointerMove(
    event: ReactPointerEvent<SVGRectElement>,
  ) {
    if (pinnedPoint) {
      return;
    }

    const coordinates =
      getSvgCoordinates(event);

    if (!coordinates) {
      return;
    }

    const nearest =
      findNearestPoint(
        coordinates.x,
        coordinates.y,
      );

    setHoveredPoint(
      nearest,
    );
  }

  function handleChartPointerLeave() {
    if (!pinnedPoint) {
      setHoveredPoint(null);
    }
  }

  function handleChartPointerDown(
    event: ReactPointerEvent<SVGRectElement>,
  ) {
    const coordinates =
      getSvgCoordinates(event);

    if (!coordinates) {
      return;
    }

    const nearest =
      findNearestPoint(
        coordinates.x,
        coordinates.y,
      );

    if (!nearest) {
      setPinnedPoint(null);
      setHoveredPoint(null);

      return;
    }

    setPinnedPoint(
      (current) =>
        current?.point.id ===
          nearest.point.id &&
        current.steamId ===
          nearest.steamId
          ? null
          : nearest,
    );

    setHoveredPoint(
      nearest,
    );
  }

  return (
    <div className={`rating-history${comparing ? " rating-history--comparison" : ""}`} ref={chartContainer}>
      <div className="rating-history__header">
        <div>
          {!comparing && <span>
            PREMIER /
            PERFORMANCE TRACKING
          </span>}

          {comparing ? <h2>Premier rating over time</h2> : <h3>Premier rating history</h3>}
        </div>

        <p>
          Post-match Premier
          rating from Leetify.
        </p>
      </div>

      <div className="rating-history__controls">
        {!comparing && <div className="rating-history__filters" role="group" aria-label="Players in rating history">
          <button
            type="button"
            aria-pressed={selectedPlayer === "ALL"}
            className={
              selectedPlayer ===
              "ALL"
                ? "active"
                : ""
            }
            onClick={() =>
              handlePlayerFilter(
                "ALL",
              )
            }
          >
            ALL PLAYERS
          </button>

          {roster.map(
            (player) => (
              <button
                type="button"
                aria-pressed={selectedPlayer === player.steamId}
                key={
                  player.steamId
                }
                className={
                  selectedPlayer ===
                  player.steamId
                    ? "active"
                    : ""
                }
                onClick={() =>
                  handlePlayerFilter(
                    player.steamId,
                  )
                }
              >
                {player.name}
              </button>
            ),
          )}
        </div>}

        <div className="rating-history__periods" role="group" aria-label="Rating history period">
          {(
            [
              "7D",
              "30D",
              "ALL",
            ] as Period[]
          ).map((option) => (
            <button
              type="button"
              key={option}
              aria-pressed={period === option}
              className={
                period === option
                  ? "active"
                  : ""
              }
              onClick={() =>
                handlePeriodChange(
                  option,
                )
              }
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="rating-history__state" role="status">
          Loading rating history…
        </div>
      )}

      {error && (
        <div className="rating-history__state">
          <p role="status">Rating history is temporarily unavailable.</p>
          <button className="surface-button" type="button" onClick={() => {
            setError(false);
            setLoading(true);
            setAttempt(value => value + 1);
          }}>Retry rating history</button>
        </div>
      )}

      {!loading &&
        !error &&
        graph && (
          <>
            <div className="rating-history__chart">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                role="img"
                aria-label="CS Rating history"
              >
                {yTicks.map(
                  (tick) => {
                    const y =
                      getY(tick);

                    return (
                      <g
                        key={
                          tick
                        }
                      >
                        <line
                          x1={
                            paddingLeft
                          }
                          x2={
                            width -
                            paddingRight
                          }
                          y1={y}
                          y2={y}
                          className="rating-history__grid-line"
                        />

                        <text
                          x={
                            paddingLeft -
                            16
                          }
                          y={
                            y + 4
                          }
                          textAnchor="end"
                          className="rating-history__axis-label"
                        >
                          {formatAxisRating(
                            tick,
                          )}
                        </text>
                      </g>
                    );
                  },
                )}

                {xTicks.map(
                  (tick) => (
                    <text
                      key={
                        tick
                      }
                      x={getX(
                        tick,
                      )}
                      y={
                        height -
                        16
                      }
                      textAnchor="middle"
                      className="rating-history__axis-label"
                    >
                      {formatDate(
                        tick,
                      )}
                    </text>
                  ),
                )}

                {chartSeries.map(
                  (series) => {
                    const isActiveSeries =
                      activeTooltip
                        ?.steamId ===
                      series.player
                        .steamId;

                    const isMuted =
                      activeTooltip !==
                        null &&
                      !isActiveSeries;

                    return (
                      <g
                        key={
                          series.player
                            .steamId
                        }
                        className={`rating-history__series ${
                          isActiveSeries
                            ? "rating-history__series--active"
                            : ""
                        } ${
                          isMuted
                            ? "rating-history__series--muted"
                            : ""
                        }`}
                      >
                        <path
                          d={
                            series.path
                          }
                          fill="none"
                          stroke={
                            series.color
                          }
                          strokeWidth={
                            isActiveSeries
                              ? 4
                              : 3
                          }
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          className="rating-history__line"
                        />

                        {series.points.map(
                          (point) => {
                            const isActivePoint =
                              activeTooltip
                                ?.point
                                .id ===
                                point.id &&
                              activeTooltip
                                .steamId ===
                                series
                                  .player
                                  .steamId;

                            return (
                              <g
                                key={
                                  point.id
                                }
                                className={`rating-history__point ${
                                  isActivePoint
                                    ? "rating-history__point--active"
                                    : ""
                                }`}
                              >
                                {isActivePoint && (
                                  <circle
                                    cx={
                                      point.x
                                    }
                                    cy={
                                      point.y
                                    }
                                    r="12"
                                    fill={
                                      series.color
                                    }
                                    className="rating-history__point-halo"
                                  />
                                )}

                                <circle
                                  cx={
                                    point.x
                                  }
                                  cy={
                                    point.y
                                  }
                                  r={
                                    isActivePoint
                                      ? 7
                                      : 4.5
                                  }
                                  fill="var(--surface-deep)"
                                  stroke={
                                    series.color
                                  }
                                  strokeWidth={
                                    isActivePoint
                                      ? 4
                                      : 3
                                  }
                                  className="rating-history__point-dot"
                                />
                              </g>
                            );
                          },
                        )}
                      </g>
                    );
                  },
                )}

                <rect
                  x={
                    paddingLeft -
                    HOVER_DISTANCE
                  }
                  y={
                    paddingTop -
                    HOVER_DISTANCE
                  }
                  width={
                    width -
                    paddingLeft -
                    paddingRight +
                    HOVER_DISTANCE *
                      2
                  }
                  height={
                    height -
                    paddingTop -
                    paddingBottom +
                    HOVER_DISTANCE *
                      2
                  }
                  fill="transparent"
                  className="rating-history__interaction-layer"
                  onPointerMove={
                    handleChartPointerMove
                  }
                  onPointerLeave={
                    handleChartPointerLeave
                  }
                  onPointerDown={
                    handleChartPointerDown
                  }
                />

                {activeTooltip && (
                  <RatingTooltip
                    tooltip={
                      activeTooltip
                    }
                    width={
                      width
                    }
                  />
                )}
              </svg>
            </div>

            <div className="rating-history__legend">
              {visiblePlayers.map(
                (player) => {
                  const color =
                    seriesColor(
                      player.steamId,
                    );

                  const isActive =
                    activeTooltip
                      ?.steamId ===
                    player.steamId;

                  const isMuted =
                    activeTooltip !==
                      null &&
                    !isActive;

                  return (
                    <div
                      key={
                        player.steamId
                      }
                      className={`rating-history__legend-item ${
                        isActive
                          ? "rating-history__legend-item--active"
                          : ""
                      } ${
                        isMuted
                          ? "rating-history__legend-item--muted"
                          : ""
                      }`}
                    >
                      <span
                        className="rating-history__legend-dot"
                        style={{
                          background:
                            color,
                        }}
                      />

                      <span>
                        {
                          player.name
                        }
                      </span>

                      <strong>
                        {player.currentRating !==
                        null
                          ? formatRating(
                              player.currentRating,
                            )
                          : "—"}
                      </strong>
                    </div>
                  );
                },
              )}
            </div>
            {comparing && visiblePlayers.length < data.length && <p className="rating-history__missing">
              No rating points for {data.filter(player => !visiblePlayers.some(series => series.steamId === player.steamId))
                .map(player => player.name).join(", ")} in this period.
            </p>}
            <RatingDetails series={chartSeries} />
          </>
        )}

      {!loading &&
        !error &&
        !graph && (
          <div className="rating-history__state">
            NO PREMIER RATING DATA
            FOR THIS PERIOD.
          </div>
        )}

      <div className="rating-history__credit">
        DATA PROVIDED BY LEETIFY
      </div>
    </div>
  );
}

function RatingDetails({ series }: { series: ChartSeries[] }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(20);
  const rows = open ? series.flatMap(({ player, points }) => points.map(point => ({ player, point })))
    .sort((a, b) => Date.parse(b.point.date) - Date.parse(a.point.date) || a.player.name.localeCompare(b.player.name)) : [];
  return <details className="rating-history__details" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>View rating changes as a table</summary>
    {open && <>
      <div className="scoreboard-scroll" tabIndex={0} role="region" aria-label="Premier rating changes">
        <table className="scoreboard">
          <caption className="sr-only">Recorded ratings in the selected period, newest first.</caption>
          <thead><tr><th scope="col">Player</th><th scope="col">Date</th><th scope="col">Map</th>
            <th scope="col">Rating</th><th scope="col">Change</th></tr></thead>
          <tbody>{rows.slice(0, limit).map(({ player, point }) => <tr key={`${player.steamId}-${point.id}`}>
            <th scope="row">{player.name}</th>
            <td><time dateTime={point.date}>{formatTooltipDate(point.date)}</time></td>
            <td>{formatMapName(point.mapName)}</td>
            <td>{formatRating(point.rating)}</td>
            <td className={point.change == null ? undefined : point.change > 0 ? "stat-up" : point.change < 0 ? "stat-down" : undefined}>
              {formatRatingChange(point.change)}
            </td>
          </tr>)}</tbody>
        </table>
      </div>
      {limit < rows.length && <button className="surface-button" type="button" onClick={() => setLimit(value => value + 20)}>Show more rating changes</button>}
    </>}
  </details>;
}

type RatingTooltipProps = {
  tooltip: TooltipPoint;
  width: number;
};

function RatingTooltip({
  tooltip,
  width,
}: RatingTooltipProps) {
  const tooltipWidth = 190;
  const tooltipHeight = 104;

  const offset = 14;

  let tooltipX =
    tooltip.x + offset;

  if (
    tooltipX +
      tooltipWidth >
    width - 10
  ) {
    tooltipX =
      tooltip.x -
      tooltipWidth -
      offset;
  }
  tooltipX = Math.max(8, tooltipX);

  let tooltipY =
    tooltip.y -
    tooltipHeight -
    offset;

  if (tooltipY < 10) {
    tooltipY =
      tooltip.y +
      offset;
  }

  const outcome =
    getOutcomeLabel(
      tooltip.point.outcome,
    );

  const changeClass =
    tooltip.change !== null &&
    tooltip.change > 0
      ? "rating-history__tooltip-change--positive"
      : tooltip.change !== null &&
          tooltip.change < 0
        ? "rating-history__tooltip-change--negative"
        : "";

  const outcomeClass =
    outcome === "WIN"
      ? "rating-history__tooltip-outcome--win"
      : outcome === "LOSS"
        ? "rating-history__tooltip-outcome--loss"
        : outcome === "DRAW"
          ? "rating-history__tooltip-outcome--draw"
          : "";

  return (
    <g
      className="rating-history__tooltip"
      pointerEvents="none"
      transform={`translate(${tooltipX} ${tooltipY})`}
    >
      <rect
        width={
          tooltipWidth
        }
        height={
          tooltipHeight
        }
        rx="10"
        className="rating-history__tooltip-bg"
      />

      <circle
        cx="14"
        cy="17"
        r="4"
        fill={
          tooltip.color
        }
      />

      <text
        x="25"
        y="20"
        className="rating-history__tooltip-player"
      >
        {
          tooltip.playerName
        }
      </text>

      <text
        x="14"
        y="43"
        className="rating-history__tooltip-label"
      >
        CS RATING
      </text>

      <text
        x="14"
        y="63"
        className="rating-history__tooltip-rating"
      >
        {formatRating(
          tooltip.point.rating,
        )}
      </text>

      <text
        x="176"
        y="62"
        textAnchor="end"
        className={`rating-history__tooltip-change ${changeClass}`}
      >
        {formatRatingChange(
          tooltip.change,
        )}
      </text>

      <text
        x="14"
        y="85"
        className="rating-history__tooltip-meta"
      >
        {formatMapName(
          tooltip.point.mapName,
        )}
      </text>

      <text
        x="176"
        y="85"
        textAnchor="end"
        className={`rating-history__tooltip-outcome ${outcomeClass}`}
      >
        {outcome}
      </text>

      <text
        x="14"
        y="98"
        className="rating-history__tooltip-date"
      >
        {formatTooltipDate(
          tooltip.point.date,
        )}
      </text>
    </g>
  );
}

function formatMapName(
  mapName: string,
) {
  return mapName
    .replace("de_", "")
    .replace("cs_", "")
    .toUpperCase();
}

export default RatingHistory;
