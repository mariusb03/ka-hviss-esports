import { useEffect, useMemo, useRef, useState } from "react";
import { players as roster } from "../../../data/players";
import type { RatingPlayer } from "../../../data/premier";
import { ratingGraph, visibleRatings, type Period } from "../../../data/rating-chart";
import { useResource } from "../../../data/use-resource";
import { loadRatings } from "../../../data/feeds";
import RatingChart from "./RatingChart";
import { RatingDetails } from "./RatingDetails";
import "./RatingHistory.css";
export default function RatingHistory({
  comparison,
  pending = false,
}: {
  comparison?: RatingPlayer[];
  pending?: boolean;
}) {
  const comparing = comparison !== undefined;
  const chartContainer = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(1000);

  const { data: team, loading: teamLoading, error, retry } = useResource(comparing ? undefined : loadRatings);
  const data = useMemo(() => comparison ?? team ?? [], [comparison, team]);
  const loading = comparing ? pending : teamLoading;
  const [period, handlePeriodChange] = useState<Period>("30D");
  const [second, pair] = useState("");
  const [selectedPlayer, handlePlayerFilter] = useState("ALL");
  useEffect(() => {
    if (!chartContainer.current) return;
    const observer = new ResizeObserver(([entry]) => setChartWidth(Math.floor(entry.contentRect.width)));
    observer.observe(chartContainer.current);
    return () => observer.disconnect();
  }, []);

  const width = Math.max(245, Math.min(1000, chartWidth - (comparing ? 18 : 38)));
  const visiblePlayers = useMemo(
    () =>
      !comparing && second && selectedPlayer !== "ALL"
        ? visibleRatings(
            data.filter((p) => p.steamId === selectedPlayer || p.steamId === second),
            period,
            "ALL",
          )
        : visibleRatings(data, period, selectedPlayer),
    [data, period, selectedPlayer, second, comparing],
  );
  const expected = comparing
    ? data
    : second
      ? roster.filter((p) => p.steamId === selectedPlayer || p.steamId === second)
      : [];
  const missing = expected.filter((p) => !visiblePlayers.some((v) => v.steamId === p.steamId));
  const graph = useMemo(
    () => ratingGraph(data, visiblePlayers, width, comparing),
    [data, visiblePlayers, width, comparing],
  );
  return (
    <div className={`rating-history${comparing ? " rating-history--comparison" : ""}`} ref={chartContainer}>
      <div className="rating-history__header">
        <div>
          {!comparing && <span>PREMIER / PERFORMANCE TRACKING</span>}

          {comparing ? <h2>Premier rating over time</h2> : <h3>Premier rating history</h3>}
        </div>

        <p>Post-match Premier rating from Leetify.</p>
      </div>

      <div className="rating-history__controls">
        {!comparing && (
          <div className="rating-picker">
            <label>
              Player{" "}
              <select
                value={selectedPlayer}
                onChange={(e) => {
                  handlePlayerFilter(e.target.value);
                  pair("");
                }}
              >
                <option value="ALL">Everyone</option>
                {roster.map((p) => (
                  <option key={p.steamId} value={p.steamId}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            {selectedPlayer !== "ALL" && (
              <label>
                Compare with{" "}
                <select value={second} onChange={(e) => pair(e.target.value)}>
                  <option value="">Solo</option>
                  {roster
                    .filter((p) => p.steamId !== selectedPlayer)
                    .map((p) => (
                      <option key={p.steamId} value={p.steamId}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>
        )}

        <div className="rating-history__periods" role="group" aria-label="Rating history period">
          {(["7D", "30D", "ALL"] as Period[]).map((option) => (
            <button
              type="button"
              key={option}
              aria-pressed={period === option}
              className={period === option ? "active" : ""}
              onClick={() => handlePeriodChange(option)}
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
          <button className="surface-button" type="button" onClick={retry}>
            Retry rating history
          </button>
        </div>
      )}

      {!loading && !error && graph && (
        <>
          <RatingChart graph={graph} key={[period, selectedPlayer, second].join("-")} />
          {missing.length > 0 && (
            <p className="rating-history__missing">
              No rating points for {missing.map((player) => player.name).join(", ")} in this period.
            </p>
          )}
          <RatingDetails series={graph.chartSeries} />
        </>
      )}

      {!loading && !error && !graph && (
        <div className="rating-history__state">NO PREMIER RATING DATA FOR THIS PERIOD.</div>
      )}

      <div className="rating-history__credit">DATA PROVIDED BY LEETIFY</div>
    </div>
  );
}
