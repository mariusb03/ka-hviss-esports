import { useState } from "react";
import type { ArchivedStatMatch } from "../data/match-stat-history";
import { formatMapName } from "../data/match-format";
const metrics = {
  dpr: "ADR",
  mvps: "Round MVPs",
  total_hs_kills: "Headshot kills",
  flash_assist: "Flash assists",
} as const;
export default function PlayerForm({ matches, id }: { matches: ArchivedStatMatch[]; id: string }) {
  const [metric, change] = useState<keyof typeof metrics>("dpr");
  const [pick, select] = useState("");
  const rows = matches.map((game) => ({ game, row: game.stats.find((p) => p.steam64_id === id) }));
  function points(k: keyof typeof metrics) {
    return rows.flatMap(({ game, row }) => {
      const value = row?.[k];
      return value == null ? [] : [{ game, value }];
    });
  }
  const recent = points(metric).slice(0, 15).reverse();
  const average = recent.reduce((n, v) => n + v.value, 0) / Math.max(1, recent.length);
  const peak = Math.max(1, ...recent.map((p) => p.value));
  const active = recent.find((p) => p.game.id === pick) ?? recent.at(-1);
  return (
    <section className="form-history">
      <h2>Personal bests</h2>
      <div className="record-grid">
        {(Object.keys(metrics) as (keyof typeof metrics)[]).map((k) => {
          const top = points(k).sort((a, b) => b.value - a.value)[0];
          return (
            <button
              key={k}
              data-record={Boolean(
                top &&
                top.game.id === rows[0]?.game.id &&
                top.value > 0 &&
                points(k).length > 1 &&
                points(k)
                  .slice(1)
                  .every((p) => p.value < top.value),
              )}
              disabled={!top}
              aria-pressed={metric === k}
              onClick={() => {
                change(k);
                select("");
              }}
            >
              {metrics[k]}
              <strong>{top ? +top.value.toFixed(1) : "—"}</strong>
              {top && (
                <small>
                  {formatMapName(top.game.map)}
                  <br />
                  <time dateTime={top.game.finishedAt}>{top.game.finishedAt.slice(0, 10)}</time>
                </small>
              )}
            </button>
          );
        })}
      </div>
      {active ? (
        <>
          <div className="form-caption">
            <b>
              {metrics[metric]} · latest {recent.length} recorded · Avg {average.toFixed(1)}
            </b>
            <a href={"#review-" + points(metric).sort((a, b) => b.value - a.value)[0].game.id}>
              View record match ↗
            </a>
          </div>
          <div className="player-plot">
            <i aria-hidden="true" style={{ bottom: (average / peak) * 100 + "%" }} />
            {recent.map(({ game, value }) => (
              <button
                key={game.id}
                aria-label={
                  formatMapName(game.map) + " " + game.finishedAt.slice(0, 10) + " · " + value.toFixed(1)
                }
                aria-pressed={game.id === active.game.id}
                onFocus={() => select(game.id)}
                onPointerEnter={() => select(game.id)}
                onClick={() => select(game.id)}
              >
                <span style={{ height: Math.max(3, (value / peak) * 100) + "%" }} />
              </button>
            ))}
          </div>
          <a aria-live="polite" href={"#review-" + active.game.id}>
            {formatMapName(active.game.map)} · {active.game.finishedAt.slice(0, 10)} · {+active.value.toFixed(1)}{" "}
            {metrics[metric]} ↗
          </a>
        </>
      ) : (
        <p>No recorded samples for this stat.</p>
      )}
    </section>
  );
}
