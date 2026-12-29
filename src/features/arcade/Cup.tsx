import { useState, useMemo, useEffect } from "react";
import { TrophyIcon, CrownIcon } from "@phosphor-icons/react";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { mapLabel } from "../../data/match-format";
import { archiveLink } from "../../data/hub";
import { portrait, mapPhoto } from "../../data/stage";
import { publishedReview } from "../../replay/published";
import { championship, points } from "./championship";
import { week } from "./results";
import "./Cup.css";

const kickoff = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
const dates = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const period = (start: string) =>
  dates.format(new Date(start)) +
  " – " +
  dates.format(Date.parse(start) + week - 1) +
  " " +
  new Date(Date.parse(start) + week - 1).getUTCFullYear();
export default function Cup({ games, partial, me }: { games: Game[]; partial: boolean; me: string }) {
  const [now, tick] = useState(() => Date.now());
  const [selected, pick] = useState("");
  const [focus, inspect] = useState("");
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const { weeks, current, hall, completed } = useMemo(() => championship(games, now), [games, now]);
  const board = weeks.find((w) => w.start === selected) ?? weeks[0];
  const live = board.start === current;
  const defending = completed.find((w) => w.start < board.start);
  const banner = live ? defending : board;
  const champs = banner?.leaders ?? [];
  const hero = champs[0];
  const { rows, challenge } = board;
  const cleared = rows.filter((r) => r.entries.some((e) => e.bonus)).length;
  const active = rows.find((r) => r.player.steamId === (focus || me)) ?? rows[0];
  const best = rows[0]?.total ?? 0;
  function choose(start: string) {
    pick(start === current ? "" : start);
    inspect("");
  }
  return (
    <div className="cup">
      <div className="cup-tools">
        <label>
          Week · UTC{" "}
          <select value={board.start} onChange={(e) => choose(e.target.value)}>
            {weeks.map((w) => (
              <option key={w.start} value={w.start}>
                {w.start === current ? "This week · " : ""}
                {period(w.start)}
              </option>
            ))}
          </select>
        </label>
        {!live ? (
          <button onClick={() => choose(current)}>This week</button>
        ) : (
          defending && <button onClick={() => choose(defending.start)}>Last winning week ↗</button>
        )}
      </div>
      {partial && <p role="status">Incomplete history · standings, titles and records are provisional.</p>}
      <div className="cup-top" key={board.start}>
        <section className="cup-banner" aria-label="Title holders">
          {hero && (
            <>
              <img className="cup-map" src={mapPhoto(hero.entries[0].game.map)} alt="" />
              <img className="cup-athlete" {...portrait(hero.player)} alt="" />
            </>
          )}
          <div>
            <small>
              <CrownIcon weight="fill" /> {live ? "Defending" : "Weekly"}{" "}
              {champs.length > 1 ? "champions" : "champion"}
            </small>
            {hero && banner ? (
              <>
                <h2>
                  {champs.map((c) => (
                    <a key={c.player.steamId} href={"#player/" + c.player.steamId}>
                      {c.player.name}
                    </a>
                  ))}
                </h2>
                <p>
                  {hero.total} pts {champs.length > 1 ? "each" : ""} · {period(banner.start)}
                </p>
              </>
            ) : (
              <h2>{live ? "First title up for grabs" : "No title awarded"}</h2>
            )}
          </div>
        </section>
        <section className="cup-mission">
          <small>Weekly challenge · +5 per game</small>
          <h2>{challenge.name}</h2>
          <p>
            Reach {challenge.target} {challenge.unit} in one game.
          </p>
          <div>
            {cleared} {cleared === 1 ? "player" : "players"} cleared · <a href="#hub">Squad goals ↗</a>
          </div>
        </section>
      </div>
      <div className="cup-board">
        <section aria-label="Weekly standings">
          <header>
            <h2>{live ? "This week’s standings" : "Final standings"}</h2>
            <span>
              {board.matches} eligible {board.matches === 1 ? "match" : "matches"}
            </span>
          </header>
          <p>Best three games · Change since the latest eligible match</p>
          {live && <p>Reload after a match to update the standings.</p>}
          {!rows.length && (
            <p className="cup-empty">
              {live ? "Play a scored game with a squadmate to enter." : "No games qualified this week."}
            </p>
          )}
          {rows.map((r) => {
            const id = r.player.steamId;
            const delta = r.prior == null ? null : r.prior - r.rank;
            const holder = defending?.leaders.some((l) => l.player.steamId === id);
            return (
              <button
                className="cup-row"
                key={id}
                onClick={() => {
                  inspect(id);
                  if (window.matchMedia("(max-width:760px)").matches)
                    requestAnimationFrame(() =>
                      document.querySelector(".cup-detail")?.scrollIntoView({ block: "nearest" }),
                    );
                }}
                aria-pressed={active === r}
              >
                <b>#{r.rank}</b>
                <img {...portrait(r.player)} alt="" />
                <span>
                  {r.player.name} {holder && <CrownIcon weight="fill" aria-label="Defending champion" />}
                  {id === me && " · You"}
                  <i key={board.start} style={{ width: (100 * r.total) / Math.max(1, best) + "%" }} />
                </span>
                <em data-rise={delta == null ? undefined : Math.sign(delta)}>
                  {delta === null ? "New" : delta === 0 ? "—" : delta > 0 ? "▲ " + delta : "▼ " + -delta}
                </em>
                <strong>{r.total} pts</strong>
              </button>
            );
          })}
        </section>
        {active && (
          <section className="cup-detail" aria-label="Points breakdown" key={active.player.steamId + board.start}>
            <header>
              <a href={"#player/" + active.player.steamId}>{active.player.name} ↗</a>
              <strong>{active.total} pts</strong>
            </header>
            <p>
              {active.total < best
                ? best - active.total + (best - active.total === 1 ? " pt" : " pts") + " to tie first"
                : active.total > 0
                  ? live
                    ? "Leading the cup"
                    : "Weekly winner"
                  : "No points yet"}{" "}
              · {Math.min(3, active.entries.length)} of {active.entries.length} counted
            </p>
            {active.entries.slice(0, 3).map((entry) => {
              const link = archiveLink(entry.game, publishedReview);
              return (
                <a className="cup-game" key={entry.game.id} href={link.href}>
                  <strong>
                    {mapLabel(entry.game.map ?? "Unknown map")} · {points(entry)} pts
                  </strong>
                  <span>
                    {kickoff.format(new Date(entry.game.finishedAt))} UTC · {link.label} ↗
                  </span>
                  <span>
                    {entry.kills} kills{entry.win ? " · +5 win" : ""}
                    {entry.bonus ? " · +5 challenge" : ""}
                  </span>
                  <span>
                    {entry.measured == null
                      ? "Challenge stat unavailable"
                      : Number(entry.measured.toFixed(2)) + " / " + challenge.target + " " + challenge.unit}
                  </span>
                </a>
              );
            })}
            {active.entries.length > 3 && <p>{active.entries.length - 3} lower or tied results excluded.</p>}
          </section>
        )}
      </div>
      <details>
        <summary>How points and titles work</summary>
        <p>
          Each kill earns 1 point. Add 5 for a win and 5 for reaching the challenge target. Missing challenge stats
          earn no bonus. Only your three highest scores count, with newer games shown first on ties.
        </p>
        <p>
          Scored games with two or more Nupix players on one side, no opposing squad members and complete squad
          kill counts qualify. Weeks start Monday at 00:00 UTC. Positive first-place ties share the title. The most
          recent winners defend until another title is awarded.
        </p>
      </details>
      <section className="cup-hall" aria-label="Cup Hall of Fame">
        <header>
          <h2>
            <TrophyIcon weight="fill" /> Hall of Fame
          </h2>
          <span>{completed.length} title weeks</span>
        </header>
        {!hall.length && <p>The first completed winning week will appear here.</p>}
        <div>
          {hall.map(({ player, titles }) => (
            <button
              key={player.steamId}
              onClick={() => {
                choose(titles[0].start);
                inspect(player.steamId);
                const weekPicker = document.querySelector<HTMLSelectElement>(".cup-tools select");
                weekPicker?.focus({ preventScroll: true });
                weekPicker?.closest(".cup-tools")?.scrollIntoView({ block: "start", behavior: "instant" });
              }}
            >
              <img {...portrait(player)} alt="" />
              <span>
                {player.name}
                <small>Last win · {titles[0].start}</small>
              </span>
              <b>×{titles.length}</b>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
