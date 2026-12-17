import { useState } from "react";
import type { ReviewRound } from "../data/match-review";
import {
  situations,
  situationLabels,
  type Situation,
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
  const unique = debriefMoments(moments, moments.length);
  const highlights = all ? unique : unique.slice(0, 3);
  const samples = new Map<Situation, { number: number; won: boolean; at: number }[]>();
  for (const item of evidence) {
    const outcome = results.find((r) => r.number === item.number);
    if (!outcome?.winner || !outcome.side || (side !== "all" && side !== outcome.side)) continue;
    for (const key of situations(item, outcome.side)) {
      const rows = samples.get(key) ?? [];
      rows.push({
        number: item.number,
        won: outcome.winner === "main",
        at:
          key === "recovery"
            ? (item.opening?.ms ?? 0)
            : key === "plant" || key === "retake"
              ? (item.plant ?? 0)
              : 0,
      });
      samples.set(key, rows);
    }
  }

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
            Ranked by player advantage, clutch difficulty and equipment gaps. Watch from up to five seconds before
            each event.
          </p>
          {unique.length > 3 && (
            <button className="surface-button" aria-pressed={all} onClick={() => expand(!all)}>
              {all ? "Top three" : "All turning points"}
            </button>
          )}
          <ol className="review-debrief__moments">
            {highlights.map((moment) => (
              <li key={moment.round}>
                <a href={roundMomentLink(id, moment.round, moment.ms - 5000)}>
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
        {samples.size > 0 && (
          <details className="review-situations">
            <summary>Economy, plants & recovery · {samples.size} situations</summary>
            <p>
              Select a round to watch. CT after plant includes saves. A likely force buy means the team started
              with $6k–16k, spent at least 75%, had fewer than four primary weapons and left at least three players
              with $500 or less. Pistol rounds require ten $800 starting balances.
            </p>
            <dl className="review-metrics">
              {(Object.keys(situationLabels) as Situation[]).map((key) => {
                const rows = samples.get(key);
                if (!rows) return null;
                const wins = rows.filter((row) => row.won).length;
                return (
                  <div key={key}>
                    <dt>{situationLabels[key]}</dt>
                    <dd>
                      <strong>{Math.round((wins * 100) / rows.length)}%</strong>
                      {wins}/{rows.length} won
                    </dd>
                    <dd>
                      {rows.map((row) => (
                        <a
                          key={row.number}
                          className="surface-button"
                          aria-label={`${situationLabels[key]} · Round ${row.number} · ${row.won ? "Won" : "Lost"}`}
                          href={roundMomentLink(id, row.number, row.at - 5000)}
                        >
                          R{row.number} {row.won ? "W" : "L"}
                        </a>
                      ))}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </details>
        )}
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
