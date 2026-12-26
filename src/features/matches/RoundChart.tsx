import { useMemo, useState } from "react";
import type { ReviewRound } from "../../data/match-review";
import type { TeamMatch } from "../../data/team-match";
import { loadTeamHistory } from "../../data/team-history";
import { useResource } from "../../data/use-resource";
import { roundInsights, roundMomentLink, type RoundEvidence } from "../../replay/round-insights";
import { forecast } from "./forecast";
import { roundOdds } from "./probability";
import "./round-chart.css";

type Props = {
  id: string;
  summary?: TeamMatch;
  rounds: ReviewRound[];
  evidence: readonly RoundEvidence[];
  own?: number;
  other?: number;
};
const signed = (n: number) => (n > 0 ? "+" : "") + n.toFixed(1) + " pp";
const pct = (value: number) => value.toFixed(1) + "%";
export function RoundChart({ id, summary, rounds, evidence, own, other }: Props) {
  const { data, loading } = useResource(loadTeamHistory);
  const prior = useMemo(
    () => (data && !data.incomplete && summary ? forecast(data.matches, summary) : null),
    [data, summary],
  );
  const initial = prior?.win ?? 50;
  const chart = useMemo(() => {
    const points = roundOdds(rounds, initial, own, other);
    if (!points) return;
    const drops = points
      .filter((p) => !p.won)
      .sort((a, b) => a.change - b.change)
      .slice(0, 3);
    const gain = points.filter((p) => p.won).sort((a, b) => b.change - a.change)[0];
    const x = (i: number) => (100 * i) / points.length;
    const path = "M0 " + (100 - initial) + points.map((p) => " L" + x(p.round) + " " + (100 - p.after)).join("");
    return { points, drops, gain, x, path };
  }, [rounds, initial, own, other]);
  const moments = useMemo(() => roundInsights(evidence, rounds).moments, [evidence, rounds]);
  const [selected, select] = useState<number>();
  if (!chart)
    return <p className="match-review__legend">Win probability needs a consistent round history and score.</p>;
  const { points, drops, gain, x, path } = chart;
  const start = selected === 0;
  const active = points[(selected ?? 0) - 1] ?? drops[0] ?? gain;
  const moment = moments.find((m) => m.round === active.round);
  const tied = own != null && own === other;
  return (
    <section className="match-review__panel probability-panel" aria-labelledby="odds-heading">
      <header>
        <h2 id="odds-heading">Match win probability</h2>
        <small>
          {loading
            ? "Loading prior games…"
            : prior
              ? "Started at " + initial + "% · " + prior.sample + " prior games"
              : "Even start · limited history"}
        </small>
      </header>
      <div className="odds-plot">
        {[100, 75, 50, 25, 0].map((y) => (
          <span key={y} style={{ top: 100 - y + "%" }}>
            {y}%
          </span>
        ))}
        {[12, 24, 30, 36]
          .filter((i) => i < points.length)
          .map((i) => (
            <i key={i} style={{ left: x(i) + "%" }}>
              {i === 12 ? "Half" : "OT"}
            </i>
          ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={path + " L100 100 H0 Z"} fill="currentColor" opacity=".09" />
          <path d={path} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" strokeWidth="2.5" />
        </svg>
        <b style={{ left: x(start ? 0 : active.round) + "%" }} />
        {points.map((p) => (
          <em
            key={p.round}
            data-win={p.won}
            data-active={!start && p === active}
            style={{ left: x(p.round) + "%", top: 100 - p.after + "%" }}
          />
        ))}
        <input
          aria-label="Inspect round"
          aria-valuetext={
            start
              ? "Start, " + initial + "% win chance"
              : "Round " + active.round + ", " + pct(active.after) + " win chance"
          }
          type="range"
          min={0}
          max={points.length}
          value={start ? 0 : active.round}
          onChange={(e) => select(+e.target.value)}
        />
      </div>
      <div className="odds-axis">
        <span>Start</span>
        <span>Tap or drag to explore</span>
        <span>R{points.length}</span>
      </div>
      <div className="odds-readout" aria-live="polite">
        {start ? (
          <div>
            <strong>Start · 0–0</strong>
            <p>
              {initial}% win · {100 - initial}% loss
            </p>
            <small>Before the first round</small>
          </div>
        ) : (
          <>
            <div>
              <strong>
                R{active.round} · {active.side} · {active.won ? "Won" : "Lost"} · {active.a}–{active.b}
              </strong>
              <p>
                {pct(active.before)} → {pct(active.after)} win <b data-win={active.won}>{signed(active.change)}</b>{" "}
                · {pct(100 - active.after)} loss
              </p>
              <small>
                Had we {active.won ? "lost" : "won"} instead · {pct(active.alternate)} win chance
              </small>
              {moment && <p>{moment.title}</p>}
            </div>
            <a
              className="surface-button"
              href={
                moment ? roundMomentLink(id, active.round, moment.ms) : "#review-" + id + "/rounds/" + active.round
              }
            >
              Watch R{active.round} ↗
            </a>
          </>
        )}
      </div>
      <div className="odds-picks">
        {drops.length > 0 && <small>Biggest drops</small>}
        {[...drops, ...(gain ? [gain] : [])].map((p) => (
          <button
            key={p.round}
            aria-pressed={!start && p === active}
            onClick={() => select(p.round)}
            className="surface-button"
          >
            {p.won ? "Best gain · " : ""}R{p.round} <b data-win={p.won}>{signed(p.change)}</b>
          </button>
        ))}
      </div>
      {tied && <p>Match drawn. The chart shows chances assuming play continues to a decisive result.</p>}
      <details>
        <summary>How to read this chart</summary>
        Each dot shows our chance of winning the match after that round. Green marks wins and coral marks losses.
        Changes are percentage points (pp). We fit a constant round chance to the opening odds, then calculate
        possible paths to 13 and three-round overtime halves at 12–12. Draws are excluded. The alternative flips
        just the selected round. Gear, side, individual plays and future results do not change the model. Review
        the replay to understand why the round swung.
      </details>
    </section>
  );
}
