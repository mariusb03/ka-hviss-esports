import { Momentum } from "./Competition";
import type { ReviewRound } from "../data/match-review";
export default function RoundsStrip({ rounds, base }: { rounds: ReviewRound[]; base: string }) {
  return (
    <section className="match-review__panel match-review__rounds" aria-labelledby="round-history-title">
      <header className="match-review__section-heading">
        <h2 id="round-history-title">Round history</h2>
        <a href={`${base}/rounds`}>
          Open 2D replay <span aria-hidden="true">→</span>
        </a>
      </header>
      <Momentum rounds={rounds} base={base} />
      <ol aria-label="Open a round in the 2D replay">
        {rounds.map((round, i) => {
          const isSwap = i > 0 && round.side && rounds[i - 1].side && round.side !== rounds[i - 1].side;
          const result = round.winner === "main" ? "W" : round.winner === "opponent" ? "L" : "—";
          const label = `Round ${round.number}${round.side ? ` · Nupix started the round on ${round.side}` : ""} · ${
            round.winner === "main"
              ? "Nupix side won"
              : round.winner === "opponent"
                ? "Opponent side won"
                : "Winner unavailable"
          }`;
          return (
            <li key={round.number} className={isSwap ? "match-review__side-swap" : undefined}>
              <a
                href={`${base}/rounds/${round.number}`}
                aria-label={label}
                title={label}
                data-result={round.winner}
              >
                <span>{round.number}</span>
                <strong>{result}</strong>
              </a>
            </li>
          );
        })}
      </ol>
      <p className="match-review__legend">W = Nupix side won · L = opponent side won · Divider = side switch</p>
    </section>
  );
}
