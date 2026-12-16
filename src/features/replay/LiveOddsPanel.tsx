import { useMemo } from "react";
import type { Motion, RoundEconomy } from "../../replay/review";
import { roundClock } from "../../replay/clock";
import { liveOdds, type OddsContext } from "./live-odds";
import "./live-odds.css";

const money = (n: number) => "$" + n.toLocaleString("en-US");
export default function LiveOdds({
  motion,
  economy,
  context,
  ms,
  seek,
}: {
  motion: Motion;
  economy?: RoundEconomy;
  context?: OddsContext;
  ms: number;
  seek: (t: number) => void;
}) {
  const line = useMemo(() => liveOdds(motion, economy, context), [motion, economy, context]);
  if (!line) return <small>Round odds need a complete 5v5 lineup.</small>;
  const { points, side, end, gear, ctSpent, tSpent } = line;
  const current = points.findLast((p) => p.ms <= ms) ?? points[0];
  const drops = points
    .filter((p) => p.event && p.change < 0)
    .sort((a, b) => a.change - b.change)
    .slice(0, 3);
  const path =
    points
      .map((p, i) => (i ? "H" + (100 * p.ms) / end + "V" + (100 - p.round) : "M0 " + (100 - p.round)))
      .join("") + "H100";
  return (
    <section className="live-chance" aria-label="In-round win probability">
      <header>
        <strong>
          {context ? "Nupix · " : ""}
          {side}
        </strong>
        <span>
          Round <b>{current.round}%</b>
        </span>
        {current.match != null && (
          <span>
            Match <b>{current.match.toFixed(1)}%</b>
          </span>
        )}
        <small>Estimate</small>
      </header>
      <div className="live-chance__meter">
        <div style={{ width: current.round + "%" }} />
      </div>
      <details>
        <summary>
          Odds timeline · {roundClock(ms)} · {current.ct} CT vs {current.t} T
        </summary>
        <div className="live-chance__chart">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 50H100" stroke="#9cafbf" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {drops.map((p) => (
            <i key={p.ms} style={{ left: (100 * p.ms) / end + "%", top: 100 - p.round + "%" }} />
          ))}
          <input
            aria-label="Seek round odds"
            type="range"
            min={0}
            max={end}
            value={Math.round(ms)}
            aria-valuetext={roundClock(ms) + ", " + current.round + " percent"}
            onChange={(e) => seek(+e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                e.stopPropagation();
                seek(Math.max(0, ms + (e.key === "ArrowRight" ? 1000 : -1000)));
              }
            }}
          />
        </div>
        <div className="live-chance__meta">
          <span>
            {roundClock(current.ms)} · {current.label}{" "}
            {current.change !== 0 && "(" + (current.change > 0 ? "+" : "") + current.change + " pp)"}
          </span>
          <span>{current.planted && current.kit ? "CT kit available" : ""}</span>
        </div>
        {drops.length > 0 && (
          <>
            <h4>Biggest round drops · select to review</h4>
            <div className="live-chance__events">
              {drops.map((p) => (
                <button type="button" key={p.ms} aria-pressed={p.ms === current.ms} onClick={() => seek(p.ms)}>
                  <time>{roundClock(p.ms)}</time>
                  <span>{p.label}</span>
                  <strong>
                    {p.round - p.change} → {p.round}%
                  </strong>
                </button>
              ))}
            </div>
          </>
        )}
        <p>
          {ctSpent != null && tSpent != null
            ? "Net spend · CT " + money(ctSpent) + " / T " + money(tSpent)
            : "Buy data unavailable"}{" "}
          · {gear ? "Starting equipment" : "Equipment unavailable"}
        </p>
        <small>
          Estimated from surviving players, available buy data, starting gear and time since plant. Pickups and
          later purchases are unavailable. Timelines reveal later events. Drops are percentage points (pp).{" "}
          {context?.neutral && "Match odds use an even start."}
        </small>
      </details>
    </section>
  );
}
