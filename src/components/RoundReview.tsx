import { useMemo, useState } from "react";
import { tradeWindowSeconds, type Review } from "../replay/review";
import RoundPlayback from "./RoundPlayback";
import RoundScoreboard from "./RoundScoreboard";
import { findHighlights, type Highlight } from "../replay/highlights";
import { replayVideos } from "../replay/videos";

function clock(seconds: number) {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export default function RoundReview({ review, reportId, initialRound, startMs }: {
  review: Review; reportId?: string; initialRound?: number; startMs?: number;
}) {
  const [selected, setSelected] = useState(() => Math.max(0, review.rounds.findIndex(round => round.number === initialRound)));
  const [view, setView] = useState<"map" | "economy" | "log" | "highlights">("map");
  const [cue, setCue] = useState<{ highlight: Highlight; sequence: number }>();
  const [seekOnOpen, setSeekOnOpen] = useState(startMs);
  const highlights = useMemo(() => findHighlights(review.rounds), [review.rounds]);
  const clipCount = reportId ? replayVideos(reportId).length : 0;
  const round = review.rounds[selected];
  if (!round) return null;
  const opening = round.duels[0];
  function selectRound(index: number) {
    setSelected(index);
    setCue(undefined);
    setSeekOnOpen(undefined);
  }
  return (<div className="replay-result">
        <header>
          {reportId ? <h2>Match replay <small>· {review.rounds.length} rounds</small></h2>
            : <h3>{review.map.replace(/^(de|cs)_/, "")} <small>· {review.rounds.length} rounds</small></h3>}
          <div className="round-select">
          <button type="button" aria-label="Previous round" disabled={selected === 0}
            onClick={() => selectRound(selected - 1)}>← Previous round</button>
          <label>Round <select value={selected} onChange={e => selectRound(Number(e.target.value))}>
            {review.rounds.map((item, index) => <option key={item.number} value={index}>{item.number}</option>)}
          </select></label>
          <button type="button" aria-label="Next round" disabled={selected === review.rounds.length - 1}
            onClick={() => selectRound(selected + 1)}>Next round →</button>
          </div>
        </header>
        <div className="view-tabs round-views" role="group" aria-label="Round views">
          <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>2D map</button>
          <button type="button" aria-pressed={view === "economy"} onClick={() => { setCue(undefined); setView("economy"); }}>Scoreboard & economy</button>
          <button type="button" aria-pressed={view === "log"} onClick={() => { setCue(undefined); setView("log"); }}>Duel log</button>
          <button type="button" aria-pressed={view === "highlights"} onClick={() => setView("highlights")}>2D highlights</button>
          {reportId && <a href={`#review-${reportId}/highlights`}>Video highlights{clipCount > 0 && ` (${clipCount})`}</a>}
        </div>
        {view === "map" ? <RoundPlayback key={`${round.number}-${cue?.sequence ?? 0}`} map={review.map} round={round}
          reportId={reportId} version={review.motionVersion} highlight={cue?.highlight} startMs={seekOnOpen} />
        : view === "economy" ? <RoundScoreboard economy={round.economy} /> :
        view === "highlights" ? <section className="replay-highlights" aria-label="2D highlights">
          <h4>2D highlights</h4>
          <p>Jump into quick multikills and opening picks on the 2D map.</p>
          {highlights.length ? <ul>{highlights.map(item => <li key={`${item.round}-${item.name}-${item.momentMs}`}>
            <button type="button" onClick={() => {
              selectRound(review.rounds.findIndex(round => round.number === item.round));
              setCue(current => ({ highlight: item, sequence: (current?.sequence ?? 0) + 1 }));
              setView("map");
            }}>
              <span>Round {item.round} · {clock(item.momentMs / 1000)}</span>
              <strong>{item.name} · {item.kills > 1 ? `${item.kills}K` : "Opening kill"}</strong>
              <span>{item.side}{item.weapons.length ? ` · ${item.weapons.join(", ")}` : ""}</span>
            </button>
          </li>)}</ul> : <p>No recorded kills to highlight.</p>}
        </section> :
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
        <dl className="round-summary">
          <div><dt>Round winner</dt><dd>{round.economy?.winner ?? "Unavailable"}</dd></div>
          <div><dt>Opening kill</dt><dd>{opening ? `${opening.attacker.name} · ${clock(opening.seconds)}` : "None recorded"}</dd></div>
          <div><dt>Enemy kills</dt><dd>{round.duels.length}</dd></div>
          <div><dt>Trades</dt><dd>{round.duels.filter(duel => duel.delay !== undefined).length}</dd></div>
        </dl>
      </div>
  );
}
