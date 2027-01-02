import { ratingText, tier, type ratingSummary } from "./ratings";
import "../../components/ui/PremierTier.css";

export function RatingRange({
  summary,
  total,
  loading,
  error,
  retry,
}: {
  summary: ReturnType<typeof ratingSummary>;
  total: number;
  loading: boolean;
  error?: Error;
  retry: () => void;
}) {
  if (!summary)
    return (
      <div className="tier-state" role="status">
        {loading ? (
          "Loading Premier ratings…"
        ) : (
          <>
            Current Premier ratings {error ? "unavailable" : "not recorded"}.{" "}
            <button type="button" onClick={retry}>
              Retry ratings
            </button>
          </>
        )}
      </div>
    );
  const { rated, best, lowest, average, spread } = summary;
  const names = (score: number) =>
    rated
      .filter((p) => p.value === score)
      .map((p) => p.name)
      .join(" · ");
  const bands = [0, 5000, 10000, 15000, 20000, 25000, 30000];
  const position = (n: number) => (spread ? ((n - lowest) / spread) * 100 : 50);
  const stops = [lowest, ...bands.filter((n) => n > lowest && n < best), best];
  return (
    <section className="od-summary" aria-label="Current Premier ratings">
      <span className="sr-only">
        {rated.length} of {total} rated
      </span>
      <div>
        <small>Best · {names(best)}</small>
        <div className="od-big" data-tier={tier(best)}>
          {ratingText(best)}
        </div>
      </div>
      <div>
        <small>Squad average</small>
        <div className="od-big" data-tier={tier(Math.round(average))}>
          {ratingText(average)}
        </div>
      </div>
      <div className="od-track tier-chart">
        {stops.slice(0, -1).map((n, i) => (
          <i
            key={n}
            data-tier={tier(n)}
            style={{
              left: spread ? position(n) + "%" : 0,
              width: spread ? position(stops[i + 1]) - position(n) + "%" : "100%",
            }}
          />
        ))}
        {rated.map((p) => (
          <span
            data-marker=""
            key={p.steamId}
            style={{ left: position(p.value) + "%" }}
            title={p.name + " · " + ratingText(p.value)}
            aria-hidden="true"
          />
        ))}
      </div>
      <div>
        <small>Lowest · {names(lowest)}</small>
        <div className="od-big" data-tier={tier(lowest)}>
          {ratingText(lowest)}
        </div>
      </div>
      <a href="#ratings">
        <small>Rating spread</small>
        <div className="od-big od-gold">{ratingText(spread)} pts</div>
      </a>
    </section>
  );
}
