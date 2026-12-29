import { ratingText, tier, type ratingSummary } from "./ratings";
import "./RatingRange.css";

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
  const same = spread === 0;
  return (
    <section className="tier-report" aria-label="Current Premier ratings">
      <header>
        <h3>Premier ratings</h3>
        <span>
          Current · {rated.length} of {total} rated
        </span>
        <a href="#ratings">Rating history ↗</a>
      </header>
      <dl>
        <div>
          <dt>Highest</dt>
          <dd data-tier={tier(best)}>{ratingText(best)}</dd>
          <small>{same && rated.length > 1 ? "All tied" : names(best)}</small>
        </div>
        <div>
          <dt>Lowest</dt>
          <dd data-tier={tier(lowest)}>{ratingText(lowest)}</dd>
          <small>{same && rated.length > 1 ? "All tied" : names(lowest)}</small>
        </div>
        <div>
          <dt>Average</dt>
          <dd data-tier={tier(Math.round(average))}>{ratingText(average)}</dd>
          <small>
            {rated.length} rated {rated.length === 1 ? "player" : "players"}
          </small>
        </div>
        <div>
          <dt>Point spread</dt>
          <dd>{ratingText(spread)}</dd>
          <small>Highest − lowest</small>
        </div>
      </dl>
      <div className="tier-chart" role="group" aria-label="Premier ratings from highest to lowest">
        <div className="tier-mean" aria-hidden="true" style={{ bottom: (average / best) * 100 + "%" }} />
        {rated.map((p) => (
          <a
            key={p.steamId}
            data-tier={tier(p.value)}
            href={"#player/" + p.steamId}
            aria-label={p.name + " · " + ratingText(p.value) + " Premier"}
            title={p.name + " · " + ratingText(p.value)}
          >
            <i style={{ height: (p.value / best) * 100 + "%" }} />
            <span>
              <b>{p.name}</b>
              <em>#{p.number}</em>
            </span>
          </a>
        ))}
      </div>
      <p>Dashed line · squad average</p>
    </section>
  );
}
