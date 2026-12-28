import { useState, useEffect } from "react";
import { weekOf } from "../../data/edition";
import { missions, week } from "./results";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { portrait } from "../../data/stage";
import "./arcade.css";
const date = (n: number) => new Date(n).toISOString().slice(0, 10);
export function SquadGoals({ games, edition }: { games: Game[]; edition?: string }) {
  const [now, tick] = useState(() => Date.now());
  const [focus, select] = useState("");
  const [chosen, setWeek] = useState("");
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const today = weekOf(new Date(now).toISOString());
  const last = date(Date.parse(today) - week);
  const selectedWeek = edition || chosen || today;
  const prior = selectedWeek === last;
  const { start, goals, contributors, played, wins, losses, draws } = missions(
    games,
    new Date(Math.min(now, Date.parse(selectedWeek) + week - 1)),
  );
  const weeks = [
    ...new Set([today, last, ...games.map((g) => weekOf(g.finishedAt)).filter((w) => w && w < today)]),
  ]
    .sort()
    .reverse();
  const cleared = goals.filter((g) => g.value >= g.target).length;
  useEffect(() => {
    if (selectedWeek === today)
      try {
        localStorage.setItem("nupix:week", today + "/" + cleared);
      } catch {
        /* optional */
      }
  }, [today, selectedWeek, cleared]);
  const recordKey = "nupix:clear:" + start;
  const [priorClears, dismiss] = useState(() => {
    try {
      return localStorage.getItem(recordKey);
    } catch {
      return null;
    }
  });
  function choose(value: string) {
    dismiss(null);
    setWeek(value);
  }
  useEffect(() => {
    if (selectedWeek === today)
      try {
        localStorage.setItem(
          recordKey,
          JSON.stringify(goals.filter((g) => g.value >= g.target).map((g) => g.title)),
        );
      } catch {
        /* optional */
      }
  }, [recordKey, goals, selectedWeek, today]);
  return (
    <section className="arc-goals" aria-label="Squad challenges">
      <header>
        <div>
          <small>
            {prior ? "Last week · " : ""}Squad challenges · {date(start)} – {date(start + week - 1)} UTC
          </small>
          <h2>{goals.filter((g) => g.value >= g.target).length} / 3 cleared</h2>
          <b className="squad-record">
            {played
              ? played +
                " played · " +
                wins +
                "W / " +
                draws +
                "D / " +
                losses +
                "L" +
                (played > wins + losses + draws ? " · " + (played - wins - losses - draws) + " unscored" : "")
              : "No squad games this week"}
          </b>
        </div>
        {!edition && (
          <button aria-pressed={prior} onClick={() => choose(chosen ? "" : last)}>
            {chosen ? "This week" : "Last week"}
          </button>
        )}
      </header>
      <div key={start}>
        {goals.map((g) => (
          <article
            key={start + g.title}
            data-stamp={
              selectedWeek === today &&
              g.value >= g.target &&
              priorClears !== null &&
              !priorClears.includes(g.title)
            }
            data-clear={g.value >= g.target}
          >
            <strong>
              <button
                className="mission-pick"
                aria-pressed={focus === start + g.title}
                onClick={() => select(focus === start + g.title ? "" : start + g.title)}
              >
                {g.title}
              </button>
            </strong>
            <span>
              {g.value >= g.target ? "✓ Complete" : g.value + " / " + g.target} · {g.unit}
            </span>
            <progress aria-label={g.title} value={Math.min(g.value, g.target)} max={g.target} />
            {g.value >= g.target && (
              <small>
                {g.value} / {g.target}
              </small>
            )}
          </article>
        ))}
      </div>
      <footer>
        {contributors.map((p) => (
          <a
            data-contributor={goals.find((g) => start + g.title === focus)?.ids.has(p.steamId)}
            key={p.steamId}
            href={"#player/" + p.steamId}
          >
            <img {...portrait(p)} alt={p.name} title={p.name} />
          </a>
        ))}
        <span>
          <a href="#hub?tab=chemistry">Build a lineup ↗</a> · Play together. Goals reset Monday at 00:00 UTC.
        </span>
      </footer>
      {!edition && (
        <label className="goal-week">
          Monday · UTC{" "}
          <select value={selectedWeek} onChange={(e) => choose(e.target.value === today ? "" : e.target.value)}>
            {weeks.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
