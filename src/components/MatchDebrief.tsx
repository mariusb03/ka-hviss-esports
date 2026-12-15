import { useState } from "react";
import type { ReviewRound } from "../data/match-review";
import {
  conversionKinds,
  conversionNames,
  debriefMoments,
  roundInsights,
  roundMomentLink,
  type RoundEvidence,
} from "../replay/round-insights";
import "./TeamReview.css";

export default function MatchDebrief({
  id,
  results,
  evidence,
}: {
  id: string;
  results: ReviewRound[];
  evidence: readonly RoundEvidence[];
}) {
  const [side, setSide] = useState<"all" | "T" | "CT">("all");
  const { moments, bySide } = roundInsights(evidence, results);
  const [all, expand] = useState(false);
  const highlights = debriefMoments(moments, all ? moments.length : 3);

  return (
    <section className="match-review__panel review-debrief" aria-labelledby="debrief-title">
      <header className="match-review__section-heading">
        <h2 id="debrief-title">Turning points</h2>
        <a href={`#review-${id}/rounds`}>
          Open replay <span aria-hidden="true">→</span>
        </a>
      </header>
      {highlights.length > 0 ? (
        <>
          <p className="nupix-muted">
            Ranked by player advantage, clutch difficulty and equipment gaps. Select a round to watch.
          </p>
          {moments.length > 3 && (
            <button className="surface-button" aria-pressed={all} onClick={() => expand(!all)}>
              {all ? "Top three" : "All turning points"}
            </button>
          )}
          <ol className="review-debrief__moments">
            {highlights.map((moment) => (
              <li key={moment.round}>
                <a href={roundMomentLink(id, moment.round, moment.ms)}>
                  <span className="review-moment__meta" data-outcome={moment.won ? "win" : "loss"}>
                    Round {moment.round} · {moment.side}
                  </span>
                  <strong>{moment.title}</strong>
                  <span>{moment.detail}</span>
                  <span className="review-moment__link">
                    Watch moment <span aria-hidden="true">→</span>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="nupix-muted">No standout swings were found in the recorded round data.</p>
      )}
      <div className="review-debrief__conversion">
        <header>
          <h3>Round conversion</h3>
          <div className="view-tabs" role="group" aria-label="Conversion by side">
            {(
              [
                ["all", "Both sides"],
                ["T", "T"],
                ["CT", "CT"],
              ] as const
            ).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={value === side} onClick={() => setSide(value)}>
                {label}
              </button>
            ))}
          </div>
        </header>
        <dl className="review-metrics">
          {conversionKinds.map((kind) => {
            const t = bySide.T[kind];
            const ct = bySide.CT[kind];
            const counts =
              side === "all" ? { wins: t.wins + ct.wins, rounds: t.rounds + ct.rounds } : bySide[side][kind];
            return (
              <div key={kind}>
                <dt>{conversionNames[kind]}</dt>
                <dd>
                  {counts.rounds ? (
                    <>
                      <strong>{Math.round((100 * counts.wins) / counts.rounds)}%</strong>
                      <span>
                        {counts.wins} of {counts.rounds} won
                      </span>
                    </>
                  ) : (
                    <span>No qualifying rounds</span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
        <details>
          <summary>How rounds are counted</summary>
          <p>
            The lead counts when both teams still have players alive and Nupix has at least two more. A low buy
            means Nupix started with at most one primary weapon and the opponents had at least four. Each stat uses
            the rounds its source data can verify.
          </p>
        </details>
      </div>
    </section>
  );
}
