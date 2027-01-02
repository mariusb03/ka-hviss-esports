import type { RosterRating } from "../../data/premier";
import { premierTrend, ratingText, tier } from "./ratings";

export function Trend({ profile }: { profile?: RosterRating }) {
  const trend = premierTrend(profile);
  if (!trend || !profile?.currentRating) return <small className="no-trend">No trend yet</small>;
  const { values, change, games } = trend;
  const min = Math.min(...values),
    range = Math.max(...values) - min;
  const path = values
    .map((v, i) => (100 * i) / games + "," + (range ? 34 - (30 * (v - min)) / range : 19))
    .join(" ");
  return (
    <span className="cs-trend" data-tier={tier(profile.currentRating)}>
      <svg aria-hidden="true" viewBox="0 0 100 38">
        <polyline
          points={path}
          stroke="currentColor"
          strokeWidth="2"
          fill="none"
          strokeLinejoin="round"
          pathLength="100"
        />
      </svg>
      <span data-direction={Math.sign(change)}>
        {change > 0 ? "+" : ""}
        {ratingText(change)}
      </span>{" "}
      · {games} {games === 1 ? "game" : "games"}
    </span>
  );
}
