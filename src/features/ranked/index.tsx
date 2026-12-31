import { useState, useEffect, useMemo, useId, useRef, type CSSProperties } from "react";
import { seasons, divisions, threshold } from "./ladder";
import { mapPhoto, portrait } from "../../data/stage";
import { archiveLink } from "../../data/hub";
import { publishedReview } from "../../replay/published";
import { formatMapName } from "../../data/match-format";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import "./ranked.css";

const colors = ["#bee1ef", "#ffab76", "#58f2be", "#73bbff", "#ffdb77"];
const nameOf = (key: string) =>
  new Date(key + "-01T12:00Z").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
function Crest({ tier }: { tier: number }) {
  const id = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 240 190" className="rk-crest" color={colors[tier]}>
      <defs>
        <linearGradient id={id} x2="0.3" y2="1">
          <stop stopColor="white" />
          <stop offset=".38" stopColor="currentColor" />
          <stop offset=".6" stopColor="#172839" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
      </defs>
      {[1, -1].map((d) => (
        <g key={d} transform={d === 1 ? "" : "translate(240 0) scale(-1 1)"} fill={"url(#" + id + ")"}>
          <path d="M85 69L5 32 24 69 90 101ZM26 80L88 108 98 131 47 111ZM52 122L102 140 109 158 72 144" />
          {tier >= 2 && <path d="M73 51L31 14 43 41Z" />}
          {tier >= 3 && <path d="M99 45L73 3 74 33Z" />}
        </g>
      ))}
      <path
        d="M120 12L189 62 171 133 120 181 69 133 51 62Z"
        fill={"url(#" + id + ")"}
        stroke="currentColor"
        strokeWidth="2"
      />
      <path d="M120 25L177 67 161 127 120 165 79 127 63 67Z" fill="#071725" />
      <path d="M120 35L168 70 120 147 72 70Z" fill="currentColor" />
      <path d="M120 35L120 147 72 70Z" fill="#fff" opacity=".42" />
      <path d="M72 70H168L120 147Z" fill="#041322" opacity=".36" />
      <path d="M120 50L149 85 120 122 91 85Z" fill="#061522" />
      <text x="120" y="93" fill="white" fontSize="22" textAnchor="middle" fontWeight="900">
        {["I", "II", "III", "IV", "V"][tier]}
      </text>
      {tier === 4 && (
        <path fill="currentColor" d="M120 0L125 13 140 14 128 23 132 38 120 29 108 38 112 23 100 14 115 13Z" />
      )}
    </svg>
  );
}
function Trophy({ index }: { index: number }) {
  return (
    <svg
      viewBox="0 0 60 64"
      aria-hidden="true"
      width="46"
      height="50"
      color={["#70ddfb", "#6df2c8", "#ffa879", "#ffda6e"][index]}
    >
      <path d="M15 12H4Q4 33 23 33M45 12H56Q56 33 37 33" fill="none" stroke="currentColor" strokeWidth="4" />
      <path fill="currentColor" d="M12 6H48Q48 36 33 40V49L45 53V59H15V53L27 49V40Q12 36 12 6" />
      <path fill="#fff" opacity=".38" d="M15 8H30V38Q16 34 15 8" />
      <text x="30" y="28" fontSize="15" fontWeight="900" fill="#061825" textAnchor="middle">
        {["3", "↑", "10", "★"][index]}
      </text>
    </svg>
  );
}

export default function Ranked({ games, initial, partial }: { games: Game[]; initial: string; partial: boolean }) {
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const all = useMemo(() => seasons(games, now), [games, now]);
  const [pick, choose] = useState("");
  const [id, inspect] = useState(initial);
  const season = all.find((s) => s.month === pick) ?? all[0];
  const { board, month, closed } = season;
  const me = board.find((r) => r.player.steamId === id) ?? board[0];
  const { player, tier, steps, series, playoff, points, rank } = me;
  const latest = steps.at(-1);
  const top = tier === divisions.length - 1;
  const title = latest ? divisions[tier] : "Unranked";
  const dialog = useRef<HTMLDialogElement>(null);
  const hero = useRef<HTMLElement>(null);
  const status = !latest
    ? closed
      ? "No eligible games"
      : "Play a scored Premier match"
    : closed
      ? "Season complete"
      : playoff
        ? series.length === 2
          ? "Decider · win to promote"
          : series[0] === "W"
            ? "Win to promote"
            : series[0] === "L"
              ? "Must win to stay in"
              : "Win two to promote"
        : top
          ? "Max division · race for #1"
          : threshold - points + " RP to promotion battle";
  const [battles, filter] = useState(false);
  const shown = battles ? steps.filter((s) => s.battle) : steps;
  const rowKey = month + player.steamId;
  return (
    <div className="rk" style={{ "--metal": colors[tier] } as CSSProperties}>
      <header>
        <label>
          Season{" "}
          <select value={month} onChange={(e) => choose(e.target.value === all[0].month ? "" : e.target.value)}>
            {all.map((s) => (
              <option value={s.month} key={s.month}>
                {nameOf(s.month)}
                {s.closed
                  ? s.board.find((r) => r.player === player)?.trophies.some((t) => t.title === "Crown" && t.earned)
                    ? " · ★ Crown"
                    : ""
                  : " · Live"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Contender{" "}
          <select value={player.steamId} onChange={(e) => inspect(e.target.value)}>
            {board.map((r) => (
              <option key={r.player.steamId} value={r.player.steamId}>
                {r.player.name}
              </option>
            ))}
          </select>
        </label>
        <details>
          <summary>Rank rules</summary>
          <p>
            Monthly Nupix ladder · resets at midnight on the first in Oslo. Scored Premier matches with all Nupix
            players on one side count. Win +30 rank points, draw +10, loss −10. Each division starts at zero and is
            protected. At 90 RP, win twice before losing twice to advance. Draws pause the series. Losing resets
            you to 60 RP. Solar has no cap. Equal division and points share a place. History corrections can change
            results. Premier ratings are unaffected.
          </p>
        </details>
      </header>
      {partial && <p role="status">Incomplete history · ranks and trophies are provisional.</p>}
      <section ref={hero} className="rk-hero" aria-label="Season rank" tabIndex={-1}>
        <div key={rowKey} className="rk-stage">
          <img src={mapPhoto(latest?.game.map ?? "de_mirage")} alt="" />
          <img {...portrait(player)} alt="" />
          <div className="rk-medal">{latest && <Crest tier={tier} />}</div>
        </div>
        <div className="rk-info" aria-live="polite">
          <small>
            {nameOf(month)} / {player.name} {rank ? " · #" + rank : ""}
          </small>
          <h2>{title}</h2>
          <b>{status}</b>
          {playoff && !closed ? (
            <div className="rk-series" aria-label="Promotion battle" role="group">
              {[0, 1, 2].map((i) => (
                <span key={i} data-result={series[i]}>
                  {series[i] === "W" ? "Win" : series[i] === "L" ? "Loss" : "Game " + (i + 1)}
                </span>
              ))}
              <b>→ {divisions[tier + 1]}</b>
            </div>
          ) : (
            !closed && !top && <progress key={rowKey} value={points} max={threshold} aria-label="Rank points" />
          )}
          <p>
            {points} RP · {me.wins} wins / {steps.length} games · Best streak {me.best}
          </p>
          {latest && (
            <button className="rk-reveal" onClick={() => dialog.current?.showModal()}>
              ✦ Reveal rank
            </button>
          )}
        </div>
      </section>
      <div className="rk-path">
        {divisions.map((d, i) => (
          <div key={d} aria-current={latest && tier === i ? "step" : undefined} data-locked={!latest || tier < i}>
            <Crest tier={i} />
            {d}
          </div>
        ))}
      </div>
      <div className="rk-grid">
        <section>
          <h3>Squad ladder</h3>
          {board.map((r) => (
            <button
              className="rk-row"
              key={r.player.steamId}
              aria-pressed={r === me}
              onClick={() => {
                inspect(r.player.steamId);
                hero.current?.focus({ preventScroll: true });
                hero.current?.scrollIntoView({ block: "nearest" });
              }}
            >
              <b>{r.rank ? "#" + r.rank : "—"}</b>
              <img {...portrait(r.player)} alt="" />
              <b>{r.player.name}</b>
              <span style={{ color: colors[r.tier] }}>
                {r.rank ? divisions[r.tier] : "—"}
                {r.playoff && <small>{closed ? "Series ended" : "Promotion"}</small>}
              </span>
              <b>{r.rank ? r.points + " RP" : "—"}</b>
            </button>
          ))}
        </section>
        <section>
          <h3>Season trophies · {me.trophies.filter((t) => t.earned).length}/4</h3>
          <div key={rowKey} className="rk-cups">
            {me.trophies.map((t, i) => (
              <div key={t.title} data-earned={t.earned}>
                <Trophy index={i} />
                <b>{t.title}</b>
                <span>{t.earned ? "Earned" : t.rule}</span>
              </div>
            ))}
          </div>
          <div className="rk-heading">
            <h3>Match log</h3>
            <button aria-pressed={battles} onClick={() => filter(!battles)}>
              Promotion battles
            </button>
          </div>
          {latest && battles && !shown.length && <p>No promotion battles this season.</p>}
          {!latest && <p>No scored Premier results this month.</p>}
          <div className="rk-log" key={rowKey + String(battles)}>
            {shown
              .slice()
              .reverse()
              .map((s) => {
                const link = archiveLink(s.game, publishedReview);
                return (
                  <a key={s.game.key} href={link.href} title={link.label}>
                    <b data-result={s.result}>{s.result}</b>
                    <span>
                      {formatMapName(s.game.map)} · {s.game.teamScore?.join("–")}
                      <small>
                        {divisions[s.tier]} · {s.points} RP
                      </small>
                    </span>
                    <b>{s.event} ↗</b>
                  </a>
                );
              })}
          </div>
        </section>
      </div>
      <dialog ref={dialog} aria-label="Rank reveal" className="rk-modal" key={rowKey}>
        <small>
          {nameOf(month)} · {player.name}
        </small>
        <div className="rk-medal">
          <Crest tier={tier} />
        </div>
        <h2>{title}</h2>
        <p>
          #{rank} · {points} RP · {latest?.event}
        </p>
        <b>{status}</b>
        <button onClick={() => dialog.current?.close()}>Continue</button>
      </dialog>
    </div>
  );
}
