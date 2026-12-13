import { useMemo, useState } from "react";
import { buildHeadToHead } from "../replay/head-to-head";
import { normalizeDemoName, type Review } from "../replay/review";

export default function MatchDuels({ demo, base, teammates }: { demo: Review; base: string; teammates: string[] }) {
  const contestants = useMemo(() => buildHeadToHead(demo.rounds), [demo]);
  const [selected, setSelected] = useState("");
  const [opponent, setOpponent] = useState("");
  const player = contestants.find(entry => entry.id === selected)
    ?? contestants.find(entry => teammates.some(name => normalizeDemoName(name) === normalizeDemoName(entry.name)))
    ?? contestants[0];
  const matchup = player?.opponents.find(entry => entry.id === opponent) ?? player?.opponents[0];

  return <section className="match-review__panel" aria-labelledby="match-duels-title">
    <header className="match-review__section-heading">
      <h2 id="match-duels-title">Head to head</h2>
      {player && <label className="match-review__picker">Player
        <select value={player.id} onChange={event => { setSelected(event.target.value); setOpponent(""); }}>
          {contestants.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select>
      </label>}
    </header>
    {player && matchup ? <>
      <p className="match-review__legend">Kills and deaths between opposing players, from the CS2 demo.</p>
      <div className="match-duels">
        <div className="scoreboard-scroll" role="region" tabIndex={0} aria-label="Head-to-head scoreboard">
          <table className="scoreboard">
            <caption className="sr-only">Opponent records for {player.name}. Select an opponent to see each duel.</caption>
            <thead><tr><th scope="col">Opponent</th><th scope="col">Kills</th><th scope="col">Deaths</th><th scope="col">Net</th></tr></thead>
            <tbody>{player.opponents.map(row => {
              const net = row.wins - row.losses;
              return <tr key={row.id}><th scope="row">
                <button type="button" className="match-duels__opponent" aria-pressed={matchup.id === row.id}
                  onClick={() => setOpponent(row.id)}>{row.name}</button>
                </th><td>{row.wins}</td><td>{row.losses}</td>
                <td className={net > 0 ? "stat-up" : net < 0 ? "stat-down" : undefined}>{net > 0 ? `+${net}` : net}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <div className="match-duels__moments">
          <h3>{player.name} vs. {matchup.name}</h3>
          <ol>{matchup.events.map(({ round, ms, won, weapon }, index) =>
            <li key={`${round}-${ms}-${index}`}><a href={`${base}/rounds/${round}?at=${ms}`}>
              <span>Round {round} · {Math.floor(ms / 60_000)}:{String(Math.floor(ms / 1000) % 60).padStart(2, "0")}</span>
              <strong>{won ? "Kill" : "Death"}</strong><span>{weapon.replaceAll("_", " ")}</span>
            </a></li>)}</ol>
        </div>
      </div>
    </> : <p>No kills between opposing players were recorded in this demo.</p>}
  </section>;
}
