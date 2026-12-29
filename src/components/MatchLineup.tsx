import { useState } from "react";
import { players } from "../data/players";
import type { ExtraStatMatch } from "../data/extra-match-stats";
import { formatLeetifyRating } from "../data/match-format";
import { portrait } from "../data/stage";

const metrics = { total_kills: "Kills", dpr: "ADR", leetify_rating: "Leetify" };
type Metric = keyof typeof metrics;
const keys = Object.keys(metrics) as Metric[];

export default function MatchLineup({ game }: { game: ExtraStatMatch }) {
  const [metric, select] = useState<Metric>("total_kills");
  const rows = players
    .flatMap((player) => {
      const line = game.stats.find((s) => s.steam64_id === player.steamId);
      if (!line) return [];
      const v = line[metric];
      return [{ player, value: typeof v === "number" && Number.isFinite(v) ? v : null }];
    })
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
  if (!rows.length) return null;
  const values = rows.flatMap((r) => (r.value === null ? [] : [r.value]));
  const mean = values.reduce((a, b) => a + b, 0) / Math.max(values.length, 1);
  const low = Math.min(0, ...values),
    span = Math.max(0, ...values) - low || 1;
  const pos = (v: number) => (100 * (v - low)) / span;
  const format = (v: number) =>
    metric === "leetify_rating" ? formatLeetifyRating(v) : v.toFixed(Number.isInteger(v) ? 0 : 1);
  return (
    <section className="pulse-board" aria-label="Squad comparison">
      <header>
        <strong>Match lineup</strong>
        <div>
          {keys.map((k) => (
            <button key={k} aria-pressed={k === metric} onClick={() => select(k)}>
              {metrics[k]}
            </button>
          ))}
        </div>
        <small aria-live="polite">
          {values.length ? "│ Squad avg " + format(mean) : "No " + metrics[metric] + " data"}
        </small>
      </header>
      <div className="pulse-rows" key={metric} data-stat={metric}>
        {rows.map(({ player: p, value: v }) => (
          <a
            data-lead={v !== null && v === values[0]}
            key={p.steamId}
            href={"#review-" + game.id + "/stats?player=" + p.steamId}
          >
            <img {...portrait(p)} alt="" />
            <span>{p.name}</span>
            <strong>{v === null ? "—" : format(v)}</strong>
            <i aria-hidden="true">
              {v !== null && (
                <>
                  <b
                    style={{ left: Math.min(pos(0), pos(v)) + "%", width: Math.abs(pos(v) - pos(0)) + "%" }}
                    data-negative={v < 0}
                  />
                  <em style={{ left: pos(mean) + "%" }} />
                </>
              )}
            </i>
          </a>
        ))}
      </div>
    </section>
  );
}
