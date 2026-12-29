import ScrollRow from "./ScrollRow";
import { Versus } from "./Versus";
import { useMemo, useState } from "react";
import { buildHeadToHead } from "../replay/head-to-head";
import { normalizeDemoName, type Review } from "../replay/review";
import { players } from "../data/players";
import MatchPlayerButtons from "./MatchPlayerButtons";

export default function MatchDuels({
  demo,
  base,
  teammates,
  oriented,
  allies,
}: {
  demo: Review;
  base: string;
  teammates: string[];
  oriented: boolean;
  allies: string[];
}) {
  const contestants = useMemo(() => {
    const rows = buildHeadToHead(demo.rounds);
    const names = new Set(rows.map((row) => normalizeDemoName(row.name)));
    for (const round of demo.rounds) {
      for (const { name } of round.economy?.players ?? round.motion?.players ?? []) {
        const normalized = normalizeDemoName(name);
        if (!normalized || names.has(normalized)) continue;
        names.add(normalized);
        rows.push({ id: `lineup-${normalized}`, name, opponents: [] });
      }
    }
    return rows;
  }, [demo]);
  const [selected, setSelected] = useState("");
  const [opponent, setOpponent] = useState("");
  const alliesSet = new Set(allies.map(normalizeDemoName));
  const roster = new Set(teammates.map(normalizeDemoName));
  const options = contestants.map(({ id, name }) => ({
    id,
    name,
    member: roster.has(normalizeDemoName(name)),
    image: players.find((item) => normalizeDemoName(item.name) === normalizeDemoName(name))?.image,
  }));
  const player =
    contestants.find((entry) => entry.id === selected) ??
    contestants.find((entry) => roster.has(normalizeDemoName(entry.name))) ??
    contestants[0];
  const matchup = player?.opponents.find((entry) => entry.id === opponent) ?? player?.opponents[0];

  let balance = 0;
  const swing = matchup?.events.find((e) => {
    balance += e.won ? 1 : -1;
    return balance === 0;
  });
  const exchange = swing ?? matchup?.events[0];
  return (
    <section className="match-review__panel" aria-labelledby="match-duels-title">
      <header className="match-review__section-heading">
        <h2 id="match-duels-title">Head to head</h2>
      </header>
      {player && (
        <MatchPlayerButtons
          selected={player.id}
          onSelect={(id) => {
            setSelected(id);
            setOpponent("");
          }}
          groups={[
            { label: "Nupix players", options: options.filter((item) => item.member) },
            {
              label: oriented ? "Other teammates" : "Other players",
              options: options.filter((i) => !i.member && alliesSet.has(normalizeDemoName(i.name))),
            },
            {
              label: "Other side",
              options: options.filter((i) => !i.member && !alliesSet.has(normalizeDemoName(i.name))),
            },
          ]}
        />
      )}
      {player && matchup ? (
        <>
          <button
            className="surface-button"
            onClick={() => document.querySelector(".match-duels__moments")?.scrollIntoView({ block: "center" })}
          >
            {matchup.wins}–{matchup.losses} · Watch {matchup.events.length} duels ↓
          </button>
          {exchange && (
            <a
              className="run-link"
              href={base + "/rounds/" + exchange.round + "?at=" + Math.max(0, exchange.ms - 2500)}
            >
              {" "}
              {swing ? "Duel tied" : "First duel"} · R{exchange.round} · {Math.floor(exchange.ms / 60000)}:
              {String(Math.floor(exchange.ms / 1000) % 60).padStart(2, "0")} ↗
            </a>
          )}{" "}
          <Versus
            key={player.id + matchup.id}
            left={player.name}
            right={matchup.name}
            metrics={[["Duels won", matchup.wins, matchup.losses]]}
          />
          <ScrollRow
            subject="duels"
            className="duel-tape"
            role="group"
            aria-label={"Replay duels for " + player.name + " against " + matchup.name}
          >
            {matchup.events.map(({ round, ms, won, weapon }, i) => (
              <a
                key={round + "-" + ms + "-" + i}
                href={base + "/rounds/" + round + "?at=" + Math.max(0, ms - 2500)}
                data-won={won}
                title={weapon.replaceAll("_", " ")}
              >
                <small>R{round}</small>
                {won ? "Kill" : "Death"}
              </a>
            ))}
          </ScrollRow>
          <p className="match-review__legend">Kills and deaths between opposing players, from the CS2 demo.</p>
          <div className="match-duels">
            <ScrollRow
              subject="scoreboard"
              className="scoreboard-scroll"
              role="region"
              tabIndex={0}
              aria-label="Head-to-head scoreboard"
            >
              <table className="scoreboard">
                <caption className="sr-only">
                  Opponent records for {player.name}. Select an opponent to see each duel.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Opponent</th>
                    <th scope="col">Kills</th>
                    <th scope="col">Deaths</th>
                    <th scope="col">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {player.opponents.map((row) => {
                    const net = row.wins - row.losses;
                    return (
                      <tr key={row.id}>
                        <th scope="row">
                          <button
                            type="button"
                            className="match-duels__opponent"
                            aria-pressed={matchup.id === row.id}
                            onClick={() => setOpponent(row.id)}
                          >
                            {row.name}
                          </button>
                        </th>
                        <td>{row.wins}</td>
                        <td>{row.losses}</td>
                        <td className={net > 0 ? "stat-up" : net < 0 ? "stat-down" : undefined}>
                          {net > 0 ? `+${net}` : net}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ScrollRow>
            <div className="match-duels__moments">
              <h3>
                {player.name} vs. {matchup.name}
              </h3>
              <ol>
                {matchup.events.map(({ round, ms, won, weapon }, index) => (
                  <li key={`${round}-${ms}-${index}`}>
                    <a href={`${base}/rounds/${round}?at=${Math.max(0, ms - 2500)}`}>
                      <span>
                        Round {round} · {Math.floor(ms / 60_000)}:
                        {String(Math.floor(ms / 1000) % 60).padStart(2, "0")}
                      </span>
                      <strong>{won ? "Kill" : "Death"}</strong>
                      <span>{weapon.replaceAll("_", " ")}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </>
      ) : (
        <p role="status">
          {player
            ? `No kills or deaths against opponents were recorded for ${player.name}.`
            : "No players were recorded in this demo."}
        </p>
      )}
    </section>
  );
}
