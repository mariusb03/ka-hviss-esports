import type { RosterRating } from "../../data/premier";
import { premierTrend, ratingText, tier } from "./ratings";

export function Trend({ profile }: { profile?: RosterRating }) {
  const trend = premierTrend(profile);
  if (!trend || !profile?.currentRating) return <small className="no-trend">No trend yet</small>;
  const { values, change, games } = trend;
  const min = Math.min(...values),
    range = Math.max(...values) - min;
  const path = values
    .map((v, i) => (108 * i) / games + "," + (range ? 45 - (40 * (v - min)) / range : 25))
    .join(" ");
  return (
    <span className="cs-trend" data-tier={tier(profile.currentRating)}>
      <svg aria-hidden="true" viewBox="0 0 110 50">
        <path d="M0 25H110" stroke="#ffffff55" strokeDasharray="3 3" />
        <polyline
          points={path}
          stroke="currentColor"
          strokeWidth="2.4"
          fill="none"
          strokeLinejoin="round"
          pathLength="100"
        />
      </svg>
      <span className={"od-change " + (change < 0 ? "od-red" : "od-mint")}>
        {change > 0 ? "▲ +" : change < 0 ? "▼ " : ""}
        {ratingText(change)}
        <span className="sr-only"> over </span>
        {games < 10 ? (
          " · " + games + (games === 1 ? " game" : " games")
        ) : (
          <span className="sr-only">10 games</span>
        )}
      </span>
    </span>
  );
}
