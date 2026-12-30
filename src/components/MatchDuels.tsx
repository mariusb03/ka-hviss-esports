import ScrollRow from "./ScrollRow";
import { identity } from "../data/identity";
import { mapPhoto, portrait } from "../data/stage";
import { roundClock } from "../replay/clock";
import { PlayIcon, ArrowsLeftRightIcon } from "@phosphor-icons/react";
import "./DuelArena.css";
import { useMemo, useState } from "react";
import { buildHeadToHead } from "../replay/head-to-head";
import { normalizeDemoName, type Review } from "../replay/review";
import { players } from "../data/players";
import MatchPlayerButtons from "./MatchPlayerButtons";

function Fighter({ name }: { name: string }) {
  const member = players.find((p) => normalizeDemoName(p.name) === normalizeDemoName(name));
  return (
    <div className="duel-fighter">
      <span aria-hidden="true">
        {member?.number ??
          (Array.from(name)
            .filter((c) => /[\p{L}\p{N}]/u.test(c))
            .slice(0, 2)
            .join("")
            .toUpperCase() ||
            "?")}
      </span>
      {member && <img {...portrait(member)} alt="" />}
      <strong>{name}</strong>
    </div>
  );
}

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
  const [selected, setSelected] = useState(() => {
    const mine = identity();
    return mine
      ? (contestants.find((entry) => normalizeDemoName(entry.name) === normalizeDemoName(mine.name))?.id ?? "")
      : "";
  });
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

  const netValues = player?.opponents.map((r) => r.wins - r.losses) ?? [];
  const bestNet = Math.max(...netValues);
  let kills = 0;
  const exchanges =
    matchup?.events.map((event, index) => {
      if (event.won) kills++;
      return { ...event, kills, deaths: index + 1 - kills };
    }) ?? [];
  const swing = exchanges.find((e) => e.kills === e.deaths);
  const exchange = swing ?? exchanges[0];
  return (
    <section className="match-review__panel duel-arena" aria-labelledby="match-duels-title">
      <header className="match-review__section-heading">
        <h2 id="match-duels-title">Head to head</h2>
        {player && (
          <small>
            {player.opponents.reduce((n, r) => n + r.wins, 0)} kills ·{" "}
            {player.opponents.reduce((n, r) => n + r.losses, 0)} deaths vs opponents
          </small>
        )}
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
          <div className="duel-layout">
            <section className="duel-feature" aria-label="Selected matchup">
              <div className="duel-stage">
                <img className="duel-scenery" src={mapPhoto(demo.map)} alt="" />
                <Fighter key={"left-" + player.id} name={player.name} />
                <div className="duel-result" aria-live="polite">
                  <small>
                    {matchup.events.length} {matchup.events.length === 1 ? "duel" : "duels"}
                  </small>
                  <div>
                    <b>{matchup.wins}</b> – <b>{matchup.losses}</b>
                  </div>
                  <div className="duel-share" key={player.id + "-" + matchup.id} aria-hidden="true">
                    <i style={{ width: (100 * matchup.wins) / matchup.events.length + "%" }} />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(matchup.id);
                      setOpponent(player.id);
                    }}
                  >
                    <ArrowsLeftRightIcon aria-hidden="true" />
                    Swap sides
                  </button>
                </div>
                <Fighter key={"right-" + matchup.id} name={matchup.name} />
              </div>
              {exchange && (
                <a
                  className="run-link"
                  href={base + "/rounds/" + exchange.round + "?at=" + Math.max(0, exchange.ms - 2500)}
                >
                  <PlayIcon weight="fill" aria-hidden="true" /> {swing ? "Equalizer" : "First duel"} · R
                  {exchange.round} · {roundClock(exchange.ms)} <span>Watch in 2D ↗</span>
                </a>
              )}
            </section>
            <section className="duel-records" aria-label="Opponent records">
              <h3>Choose opponent</h3>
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
                        <tr key={row.id} data-current={matchup.id === row.id}>
                          <th scope="row">
                            <button
                              type="button"
                              className="match-duels__opponent"
                              aria-pressed={matchup.id === row.id}
                              onClick={() => {
                                setOpponent(row.id);
                                if (matchMedia("(max-width:800px)").matches)
                                  document.querySelector(".duel-feature")?.scrollIntoView({ block: "nearest" });
                              }}
                            >
                              {row.name}
                            </button>
                          </th>
                          <td>{row.wins}</td>
                          <td>{row.losses}</td>
                          <td className={net > 0 ? "stat-up" : net < 0 ? "stat-down" : undefined}>
                            {net > 0 ? `+${net}` : net}
                            {net === bestNet && net > Math.min(...netValues) && (
                              <span role="img" aria-label="Best net" title="Best net">
                                {" "}
                                ★
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollRow>
            </section>
          </div>
          <div className="duel-history">
            <h3>Every exchange · {matchup.events.length}</h3>
            <small>Pick a duel to watch the lead-in.</small>
          </div>
          <ScrollRow
            key={player.id + "-" + matchup.id}
            subject="duels"
            className="duel-tape"
            role="group"
            aria-label={"Replay duels for " + player.name + " against " + matchup.name}
          >
            {exchanges.map(({ round, ms, won, weapon, kills, deaths }, i) => (
              <a
                key={round + "-" + ms + "-" + i}
                href={base + "/rounds/" + round + "?at=" + Math.max(0, ms - 2500)}
                data-won={won}
              >
                <small>
                  R{round} · {roundClock(ms)}
                </small>
                <strong>
                  <PlayIcon aria-hidden="true" weight="fill" />
                  {won ? "Kill" : "Death"}{" "}
                  <b title="Running score">
                    {kills}–{deaths}
                  </b>
                </strong>
                <span>{weapon.replaceAll("_", " ")}</span>
              </a>
            ))}
          </ScrollRow>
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
