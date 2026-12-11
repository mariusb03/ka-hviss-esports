import { useState } from "react";
import { tradeWindowSeconds, type Review } from "../replay/review";
import RoundPlayback from "./RoundPlayback";
import RoundScoreboard from "./RoundScoreboard";

function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function RoundReview({ review, reportId }: { review: Review; reportId?: string }) {
  const [selected, setSelected] = useState(0);
  const [view, setView] = useState<"map" | "economy" | "log">("map");
  const round = review.rounds[selected];
  if (!round) return null;
  const opening = round.duels[0];
  return (<div className="replay-result">
        <header>
          <h3>{reportId ? "Match replay" : review.map.replace(/^(de|cs)_/, "")} <small>· {review.rounds.length} rounds</small></h3>
          <div className="round-select">
          <button type="button" aria-label="Previous round" disabled={selected === 0}
            onClick={() => setSelected(index => index - 1)}>← Previous round</button>
          <label>Round <select value={selected} onChange={e => setSelected(Number(e.target.value))}>
            {review.rounds.map((item, index) => <option key={item.number} value={index}>{item.number}</option>)}
          </select></label>
          <button type="button" aria-label="Next round" disabled={selected === review.rounds.length - 1}
            onClick={() => setSelected(index => index + 1)}>Next round →</button>
          </div>
        </header>
        <dl className="round-summary">
          <div><dt>Round winner</dt><dd>{round.economy?.winner ?? "Unavailable"}</dd></div>
          <div><dt>Opening kill</dt><dd>{opening ? `${opening.attacker.name} · ${clock(opening.seconds)}` : "None recorded"}</dd></div>
          <div><dt>Enemy kills</dt><dd>{round.duels.length}</dd></div>
          <div><dt>Trades</dt><dd>{round.duels.filter(duel => duel.delay !== undefined).length}</dd></div>
        </dl>
        <div className="view-tabs" role="group" aria-label="Round views">
          <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>2D map</button>
          <button type="button" aria-pressed={view === "economy"} onClick={() => setView("economy")}>Scoreboard & economy</button>
          <button type="button" aria-pressed={view === "log"} onClick={() => setView("log")}>Duel log</button>
        </div>
        {view === "map" ? <RoundPlayback key={round.number} map={review.map} round={round} reportId={reportId} version={review.motionVersion} />
        : view === "economy" ? <RoundScoreboard economy={round.economy} /> :
        <section className="duel-log" aria-label="Round duel log">
        <p>Time starts when freeze time ends. A trade means a teammate killed the opponent within {tradeWindowSeconds} seconds of the death.</p>
        {round.duels.length ? <ol className="replay-timeline">
          {round.duels.map((duel, index) => <li key={index}>
            <time>{clock(duel.seconds)}</time>
            <div>
              {index === 0 && <strong className="replay-opening">Opening duel</strong>}
              <div><b>{duel.attacker.name}</b> ({duel.attacker.side}) killed <b>{duel.victim.name}</b> ({duel.victim.side})</div>
              {duel.delay !== undefined && <span className="replay-trade">Traded {duel.tradedVictim}’s death after {duel.delay.toFixed(2)} s</span>}
            </div>
            <small>{duel.weapon}</small>
          </li>)}
        </ol> : <p>No opposing-player kills recorded in this round.</p>}
        </section>}
      </div>
  );
}
