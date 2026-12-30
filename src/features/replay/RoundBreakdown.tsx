import { useMemo, useRef } from "react";
import { CaretDownIcon, PlayIcon } from "@phosphor-icons/react";
import { roundClock } from "../../replay/clock";
import { players } from "../../data/players";
import { portrait, mapPhoto } from "../../data/stage";
import { normalizeDemoName } from "../../replay/review";
import type { Motion, Position, Round } from "../../replay/review";
import { breakdown } from "./breakdown";
import "./RoundBreakdown.css";

export default function RoundBreakdown({
  initiallyOpen,
  round,
  motion,
  map,
  ms,
  play,
}: {
  initiallyOpen?: boolean;
  round: Round;
  motion: Motion;
  map: string;
  ms: number;
  play: (time: number, at?: Position) => void;
}) {
  const { winner, opening, kills, trades, spend, spotlight, moments, pistol } = useMemo(
    () => breakdown(round, motion),
    [round, motion],
  );
  const active = moments.findLastIndex((m) => m.ms <= ms);
  const attacker = opening?.attacker;
  const member =
    attacker &&
    players.find(
      (p) =>
        p.steamId === attacker.id ||
        (/^\d{1,3}$/.test(attacker.id) &&
          normalizeDemoName(p.name) === normalizeDemoName(attacker.name) &&
          motion.players.filter((m) => normalizeDemoName(m.name) === normalizeDemoName(attacker.name)).length ===
            1),
    );
  const panel = useRef<HTMLDetailsElement>(null);
  function jump(moment: { ms: number; at?: Position }) {
    if (panel.current) {
      panel.current.open = false;
      panel.current.querySelector("summary")?.focus({ preventScroll: true });
    }
    play(moment.ms, moment.at);
  }
  const ct = spend?.CT,
    t = spend?.T;
  return (
    <details open={initiallyOpen} className="round-summary" ref={panel} data-side={winner}>
      <summary>
        <span className="break-art" style={{ backgroundImage: "url(" + mapPhoto(map) + ")" }}>
          {member && <img {...portrait(member)} alt="" />}
          <b>R{round.number}</b>
        </span>
        <span>
          <strong>Round breakdown</strong>
          <small>
            {winner && <b>{winner} win · </b>}
            {kills} {kills === 1 ? "kill" : "kills"} · {trades} {trades === 1 ? "trade" : "trades"}
          </small>
        </span>
        <CaretDownIcon aria-hidden="true" weight="bold" />
      </summary>
      <div className="break-body">
        {ct != null && t != null ? (
          <div className="break-cash">
            <b>CT ${ct.toLocaleString("en-US")}</b>
            <span>{pistol ? "Pistol spend" : "Spend"}</span>
            <b>T ${t.toLocaleString("en-US")}</b>
            {ct + t > 0 && (
              <i aria-hidden="true">
                <i style={{ width: (100 * ct) / (ct + t) + "%" }} />
              </i>
            )}
          </div>
        ) : (
          <small>Round spend unavailable</small>
        )}
        {opening && (
          <div className="break-intro" style={{ backgroundImage: "url(" + mapPhoto(map) + ")" }}>
            {member && <img {...portrait(member)} alt="" />}
            <div>
              <small>Opening duel · {opening.attacker.side}</small>
              <b>{opening.attacker.name}</b>
              <span>
                {winner
                  ? winner === opening.attacker.side
                    ? winner + " won after the opener"
                    : winner + " recovered to win"
                  : "First kill"}
              </span>
            </div>
          </div>
        )}
        {spotlight && (
          <button className="break-pick" onClick={() => jump(spotlight)}>
            <PlayIcon weight="fill" aria-hidden="true" />
            <span>{spotlight.label}</span>
            <time>{roundClock(spotlight.ms)}</time>
          </button>
        )}
        {moments.length ? (
          <ol aria-label="Round sequence">
            {moments.map((moment, i) => (
              <li key={i}>
                <button
                  data-side={moment.side}
                  aria-current={active === i ? "step" : undefined}
                  onClick={() => jump(moment)}
                >
                  <time>{roundClock(moment.ms)}</time>
                  <span>
                    {moment.label}
                    <small>{moment.detail}</small>
                  </span>
                  <PlayIcon aria-hidden="true" weight="fill" />
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p>No duels or objectives recorded.</p>
        )}
      </div>
    </details>
  );
}
