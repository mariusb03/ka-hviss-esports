import { useState } from "react";
import { tradeWindowSeconds, type Review } from "../replay/review";
import RoundPlayback from "./RoundPlayback";

function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function RoundReview({ review, reportId }: { review: Review; reportId?: string }) {
  const [selected, setSelected] = useState(0);
  const round = review.rounds[selected];
  if (!round) return null;
  return (<div className="replay-result">
        <header>
          <h3>{review.map.replace(/^(de|cs)_/, "")} <small>· {review.rounds.length} rounds</small></h3>
          <label>Round <select value={selected} onChange={e => setSelected(Number(e.target.value))}>
            {review.rounds.map((item, index) => <option key={item.number} value={index}>{item.number}</option>)}
          </select></label>
        </header>
        <RoundPlayback key={round.number} map={review.map} round={round} reportId={reportId} version={review.motionVersion} />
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
      </div>
  );
}
