import ScrollRow from "../../../components/ScrollRow";
import { useState } from "react";
import type { ChartSeries, TooltipPoint } from "../../../data/rating-chart";
import { formatCsRating as formatRating, formatRatingChange, formatMapName } from "../../../data/match-format";
function formatTooltipDate(date: string) {
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Europe/Oslo",
  })
    .format(new Date(date))
    .toUpperCase();
}

function getOutcomeLabel(outcome: string) {
  const value = outcome.toLowerCase();

  if (value === "win" || value === "won") {
    return "WIN";
  }

  if (value === "loss" || value === "lost") {
    return "LOSS";
  }

  if (value === "draw" || value === "tie") {
    return "DRAW";
  }

  return outcome.toUpperCase();
}

export function RatingDetails({ series }: { series: ChartSeries[] }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(20);
  const rows = open
    ? series
        .flatMap(({ player, points }) => points.map((point) => ({ player, point })))
        .sort(
          (a, b) =>
            Date.parse(b.point.date) - Date.parse(a.point.date) || a.player.name.localeCompare(b.player.name),
        )
    : [];
  return (
    <details className="rating-history__details" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>View rating changes as a table</summary>
      {open && (
        <>
          <ScrollRow
            subject="scoreboard"
            className="scoreboard-scroll"
            tabIndex={0}
            role="region"
            aria-label="Premier rating changes"
          >
            <table className="scoreboard">
              <caption className="sr-only">Recorded ratings in the selected period, newest first.</caption>
              <thead>
                <tr>
                  <th scope="col">Player</th>
                  <th scope="col">Date</th>
                  <th scope="col">Map</th>
                  <th scope="col">Rating</th>
                  <th scope="col">Change</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, limit).map(({ player, point }) => (
                  <tr key={`${player.steamId}-${point.id}`}>
                    <th scope="row">{player.name}</th>
                    <td>
                      <time dateTime={point.date}>{formatTooltipDate(point.date)}</time>
                    </td>
                    <td>{formatMapName(point.mapName)}</td>
                    <td>{formatRating(point.rating)}</td>
                    <td
                      className={
                        point.change == null
                          ? undefined
                          : point.change > 0
                            ? "stat-up"
                            : point.change < 0
                              ? "stat-down"
                              : undefined
                      }
                    >
                      {formatRatingChange(point.change)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollRow>
          {limit < rows.length && (
            <button className="surface-button" type="button" onClick={() => setLimit((value) => value + 20)}>
              Show more rating changes
            </button>
          )}
        </>
      )}
    </details>
  );
}

type RatingTooltipProps = {
  tooltip: TooltipPoint;
  width: number;
};

export function RatingTooltip({ tooltip, width }: RatingTooltipProps) {
  const tooltipWidth = 190;
  const tooltipHeight = 104;

  const offset = 14;

  let tooltipX = tooltip.x + offset;

  if (tooltipX + tooltipWidth > width - 10) {
    tooltipX = tooltip.x - tooltipWidth - offset;
  }
  tooltipX = Math.max(8, tooltipX);

  let tooltipY = tooltip.y - tooltipHeight - offset;

  if (tooltipY < 10) {
    tooltipY = tooltip.y + offset;
  }

  const outcome = getOutcomeLabel(tooltip.point.outcome);

  const changeClass =
    tooltip.change !== null && tooltip.change > 0
      ? "rating-history__tooltip-change--positive"
      : tooltip.change !== null && tooltip.change < 0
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
    <g className="rating-history__tooltip" pointerEvents="none" transform={`translate(${tooltipX} ${tooltipY})`}>
      <rect width={tooltipWidth} height={tooltipHeight} rx="10" className="rating-history__tooltip-bg" />

      <circle cx="14" cy="17" r="4" fill={tooltip.color} />

      <text x="25" y="20" className="rating-history__tooltip-player">
        {tooltip.playerName}
      </text>

      <text x="14" y="43" className="rating-history__tooltip-label">
        CS RATING
      </text>

      <text x="14" y="63" className="rating-history__tooltip-rating">
        {formatRating(tooltip.point.rating)}
      </text>

      <text x="176" y="62" textAnchor="end" className={`rating-history__tooltip-change ${changeClass}`}>
        {formatRatingChange(tooltip.change)}
      </text>

      <text x="14" y="85" className="rating-history__tooltip-meta">
        {formatMapName(tooltip.point.mapName)}
      </text>

      <text x="176" y="85" textAnchor="end" className={`rating-history__tooltip-outcome ${outcomeClass}`}>
        {outcome}
      </text>

      <text x="14" y="98" className="rating-history__tooltip-date">
        {formatTooltipDate(tooltip.point.date)}
      </text>
    </g>
  );
}
