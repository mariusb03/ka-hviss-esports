import ScrollRow from "../../../components/ScrollRow";
import { useState, type PointerEvent } from "react";
import {
  endpointLabels,
  nearestPoint,
  HOVER_DISTANCE,
  type RatingGraph,
  type TooltipPoint,
} from "../../../data/rating-chart";
import { formatMapName, formatRatingChange, formatCsRating as formatRating } from "../../../data/match-format";
import { RatingTooltip } from "./RatingDetails";
function formatAxisRating(rating: number) {
  return `${Math.round(rating / 10) / 100}K`;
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
  const [pin, setPinned] = useState<TooltipPoint | null>(null);
  const pinned = pin
    ? (interactionPoints.find((p) => p.steamId === pin.steamId && p.point.id === pin.point.id) ?? null)
    : null;
  const activeTooltip = pinned ?? (hovered && interactionPoints.includes(hovered) ? hovered : null);
  const labels = endpointLabels(chartSeries, paddingTop, height - paddingBottom);
  const selected = pinned ? interactionPoints.filter((p) => p.steamId === pinned.steamId) : [];
  const cursor = selected.findIndex((p) => p.point.id === pinned?.point.id);
  function pick(next: TooltipPoint | null) {
    setHovered(null);
    setPinned(next);
  }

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
      <ScrollRow subject="rating chart" className="rating-history__chart">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="CS Rating history">
          {width < 550 && activeTooltip && (
            <text x={paddingLeft} y={18} fill={activeTooltip.color} fontSize="13">
              {activeTooltip.playerName} · {formatRating(activeTooltip.point.rating)}
            </text>
          )}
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

                <text x={paddingLeft - 6} y={y + 4} textAnchor="end" className="rating-history__axis-label">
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
              textAnchor={width < 550 && tick === xTicks.at(-1) && xTicks.length > 1 ? "end" : "middle"}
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
                  d={series.path}
                  fill="none"
                  stroke={series.color}
                  strokeWidth={isActiveSeries ? 4 : 3}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  className="rating-history__line"
                />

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

          {width >= 550 &&
            labels.map(({ player, end, y, color }) => (
              <g key={player.steamId}>
                <path
                  d={`M ${end.x + 5} ${end.y} L ${width - paddingRight + 12} ${y}`}
                  stroke={color}
                  strokeDasharray="3 3"
                  opacity={activeTooltip && activeTooltip.steamId !== player.steamId ? 0.2 : 0.8}
                />
                <text
                  x={width - paddingRight + 18}
                  y={y + 5}
                  fill={color}
                  fontSize="15"
                  fontWeight={activeTooltip?.steamId === player.steamId ? 900 : 600}
                >
                  {player.name}
                </text>
              </g>
            ))}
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

          {activeTooltip && !pinned && <RatingTooltip tooltip={activeTooltip} width={width} />}
        </svg>
      </ScrollRow>

      <p className="rating-hint">
        Select a player below to trace their line and step through matches. Ratings show the last point in this
        period.
      </p>
      <div className="rating-history__legend">
        {chartSeries.map(({ player, color, points }) => {
          const isActive = activeTooltip?.steamId === player.steamId;

          const isMuted = activeTooltip !== null && !isActive;

          return (
            <button
              type="button"
              aria-pressed={pinned?.steamId === player.steamId}
              aria-label={"Trace " + player.name}
              onClick={() =>
                pick(
                  pinned?.steamId === player.steamId
                    ? null
                    : (interactionPoints.findLast((p) => p.steamId === player.steamId) ?? null),
                )
              }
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

              <strong>{formatRating(points.at(-1)!.rating)}</strong>
            </button>
          );
        })}
      </div>
      {pinned && cursor >= 0 && (
        <div className="rating-inspector">
          <output aria-live="polite">
            {pinned.playerName} · {formatDate(Date.parse(pinned.point.date))} ·{" "}
            {formatMapName(pinned.point.mapName)} · {pinned.point.outcome} · {formatRating(pinned.point.rating)} (
            {formatRatingChange(pinned.change)})
          </output>
          <div>
            <button
              type="button"
              disabled={cursor === 0}
              onClick={() => pick(selected[cursor - 1])}
              aria-label="Earlier rating"
            >
              ←
            </button>
            <input
              aria-label="Match in rating history"
              type="range"
              min={0}
              max={selected.length - 1}
              value={cursor}
              aria-valuetext={`Match ${cursor + 1} of ${selected.length}`}
              onChange={(e) => pick(selected[e.currentTarget.valueAsNumber])}
            />
            <button
              type="button"
              disabled={cursor === selected.length - 1}
              onClick={() => pick(selected[cursor + 1])}
              aria-label="Later rating"
            >
              →
            </button>
          </div>
          <a href={"https://leetify.com/app/match-details/" + encodeURIComponent(pinned.point.id) + "/overview"}>
            Match {cursor + 1} of {selected.length} on Leetify ↗
          </a>
          <button type="button" onClick={() => pick(null)}>
            Clear selection
          </button>
        </div>
      )}
    </>
  );
}
