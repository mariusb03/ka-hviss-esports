import ScrollRow from "../../../components/ScrollRow";
import { useState, type PointerEvent } from "react";
import { nearestPoint, HOVER_DISTANCE, type RatingGraph, type TooltipPoint } from "../../../data/rating-chart";
import { formatCsRating as formatRating } from "../../../data/match-format";
import { RatingTooltip } from "./RatingDetails";
function formatAxisRating(rating: number) {
  return `${Math.round(rating / 1000)}K`;
}

function formatDate(timestamp: number) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    timeZone: "Europe/Oslo",
  })
    .format(new Date(timestamp))
    .toUpperCase();
}

export default function RatingChart({ graph }: { graph: RatingGraph }) {
  const {
    chartSeries,
    interactionPoints,
    xTicks,
    yTicks,
    getX,
    getY,
    width,
    height,
    paddingLeft,
    paddingRight,
    paddingTop,
    paddingBottom,
  } = graph;
  const [hovered, setHovered] = useState<TooltipPoint | null>(null);
  const [pinned, setPinned] = useState<TooltipPoint | null>(null);
  const activeTooltip = pinned ?? hovered;
  function hitTest(event: PointerEvent<SVGRectElement>) {
    const rect = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return null;
    return nearestPoint(
      interactionPoints,
      ((event.clientX - rect.left) / rect.width) * width,
      ((event.clientY - rect.top) / rect.height) * height,
    );
  }
  function handleChartPointerMove(event: PointerEvent<SVGRectElement>) {
    if (!pinned) setHovered(hitTest(event));
  }
  function handleChartPointerLeave() {
    if (!pinned) setHovered(null);
  }
  function handleChartPointerDown(event: PointerEvent<SVGRectElement>) {
    const nearest = hitTest(event);
    setPinned(
      pinned && pinned.point.id === nearest?.point.id && pinned.steamId === nearest.steamId ? null : nearest,
    );
    setHovered(nearest);
  }
  return (
    <>
      {chartSeries.length <= 2 &&
        chartSeries.map(({ player, points }) => {
          const selected =
            pinned?.steamId === player.steamId
              ? points.findIndex((p) => p.id === pinned.point.id)
              : points.length - 1;
          const p = points[selected] ?? points.at(-1);
          return (
            p && (
              <label className="rating-cursor" key={player.steamId}>
                {player.name} · {p.date.slice(0, 10)} · {formatRating(p.rating)}{" "}
                {p.change != null && "(" + (p.change > 0 ? "+" : "") + p.change + ")"}
                <input
                  type="range"
                  aria-label={player.name + " match date"}
                  aria-valuetext={p.date + " · " + p.rating}
                  min={0}
                  max={points.length - 1}
                  value={selected}
                  onChange={(e) => {
                    const point = points[+e.target.value];
                    setPinned(
                      interactionPoints.find((i) => i.steamId === player.steamId && i.point.id === point.id) ??
                        null,
                    );
                  }}
                />
              </label>
            )
          );
        })}
      <ScrollRow subject="rating chart" className="rating-history__chart">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="CS Rating history">
          {yTicks.map((tick) => {
            const y = getY(tick);

            return (
              <g key={tick}>
                <line
                  x1={paddingLeft}
                  x2={width - paddingRight}
                  y1={y}
                  y2={y}
                  className="rating-history__grid-line"
                />

                <text x={paddingLeft - 16} y={y + 4} textAnchor="end" className="rating-history__axis-label">
                  {formatAxisRating(tick)}
                </text>
              </g>
            );
          })}

          {xTicks.map((tick) => (
            <text
              key={tick}
              x={getX(tick)}
              y={height - 16}
              textAnchor="middle"
              className="rating-history__axis-label"
            >
              {formatDate(tick)}
            </text>
          ))}

          {chartSeries.map((series) => {
            const isActiveSeries = activeTooltip?.steamId === series.player.steamId;

            const isMuted = activeTooltip !== null && !isActiveSeries;

            return (
              <g
                key={series.player.steamId}
                className={`rating-history__series ${isActiveSeries ? "rating-history__series--active" : ""} ${
                  isMuted ? "rating-history__series--muted" : ""
                }`}
              >
                <path
                  pathLength={1}
                  data-trace={chartSeries.length <= 2}
                  d={series.path}
                  fill="none"
                  stroke={series.color}
                  strokeWidth={isActiveSeries ? 4 : 3}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className="rating-history__line"
                />

                {chartSeries.length <= 2 && series.points.length > 0 && (
                  <text
                    x={series.points.at(-1)!.x - 3}
                    y={series.points.at(-1)!.y - 12}
                    fill={series.color}
                    textAnchor="end"
                    fontSize="13"
                  >
                    {series.player.name}
                  </text>
                )}
                {series.points.map((point) => {
                  const isActivePoint =
                    activeTooltip?.point.id === point.id && activeTooltip.steamId === series.player.steamId;

                  return (
                    <g
                      key={point.id}
                      className={`rating-history__point ${isActivePoint ? "rating-history__point--active" : ""}`}
                    >
                      {isActivePoint && (
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r="12"
                          fill={series.color}
                          className="rating-history__point-halo"
                        />
                      )}

                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={isActivePoint ? 7 : 4.5}
                        fill="var(--surface-deep)"
                        stroke={series.color}
                        strokeWidth={isActivePoint ? 4 : 3}
                        className="rating-history__point-dot"
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          <rect
            x={paddingLeft - HOVER_DISTANCE}
            y={paddingTop - HOVER_DISTANCE}
            width={width - paddingLeft - paddingRight + HOVER_DISTANCE * 2}
            height={height - paddingTop - paddingBottom + HOVER_DISTANCE * 2}
            fill="transparent"
            className="rating-history__interaction-layer"
            onPointerMove={handleChartPointerMove}
            onPointerLeave={handleChartPointerLeave}
            onPointerDown={handleChartPointerDown}
          />

          {activeTooltip && <RatingTooltip tooltip={activeTooltip} width={width} />}
        </svg>
      </ScrollRow>

      <div className="rating-history__legend">
        {chartSeries.map(({ player, color }) => {
          const isActive = activeTooltip?.steamId === player.steamId;

          const isMuted = activeTooltip !== null && !isActive;

          return (
            <div
              key={player.steamId}
              className={`rating-history__legend-item ${isActive ? "rating-history__legend-item--active" : ""} ${
                isMuted ? "rating-history__legend-item--muted" : ""
              }`}
            >
              <span
                className="rating-history__legend-dot"
                style={{
                  background: color,
                }}
              />

              <span>{player.name}</span>

              <strong>{player.currentRating !== null ? formatRating(player.currentRating) : "—"}</strong>
            </div>
          );
        })}
      </div>
    </>
  );
}
