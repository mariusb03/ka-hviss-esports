import { Evolution } from "../../chronicle";
import { useState } from "react";
import type { TeamHistory } from "../../../data/team-history";
import type { Player } from "../../../data/players";
import { progress, archiveLink } from "../../../data/hub";
import { formatDate, formatMapName, formatLeetifyRating, formatMetric } from "../../../data/match-format";
import { portrait, mapPhoto } from "../../../data/stage";
import { publishedReview } from "../../../replay/published";
import { careerGames, events, personalBest, rivalries, type EventStat } from "./rivalry";
import "./CareerStage.css";
import { PlayerDNA } from "./PlayerDNA";

const recordDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Oslo",
});
const keys = Object.keys(events) as EventStat[];
function value(key: EventStat, n: number) {
  return key === "leetify_rating" ? formatLeetifyRating(n) : formatMetric(n, key === "dpr" ? 1 : 0);
}
function scoreline(key: EventStat, a: number, b: number) {
  const first = value(key, a),
    second = value(key, b);
  if (a !== b && first === second) {
    const factor = key === "leetify_rating" ? 100 : 1;
    for (let digits = 2; digits <= 6; digits++) {
      const x = (a * factor).toFixed(digits),
        y = (b * factor).toFixed(digits);
      if (x !== y) return x + " vs " + y;
    }
    return a > b ? "Left leads before rounding" : "Right leads before rounding";
  }
  return first + " vs " + second;
}
export function CareerStage({ player, history }: { player: Player; history: TeamHistory }) {
  const [stat, choose] = useState<EventStat>("leetify_rating");
  const [opponent, select] = useState("");
  const id = player.steamId;
  const games = careerGames(history.matches, id);
  const { level, xp, title } = progress(games, id);
  const pairs = rivalries(games, id, stat);
  const { rival, rounds, ahead, behind, ties, race, shared } =
    pairs.find((p) => p.rival.steamId === opponent) ?? pairs[0];
  const latest = rounds[0];
  return (
    <>
      <PlayerDNA history={history} player={player} rival={rival} select={select} />
      <section className="career-stage" id="rivalry" aria-label="Career and rivalry">
        <div className="career-pass">
          <header>
            <b>LV {level}</b>
            <h2>{title}</h2>
            <span>{xp.toLocaleString("en-US")} XP</span>
          </header>
          <div className="xp-track">
            <i style={{ width: (xp % 100) + "%" }} />
          </div>
          <p>
            {100 - (xp % 100)} XP to level {level + 1} · {games.length} archived games
            {history.incomplete || !history.live ? " · Partial history" : ""}
          </p>
          <Evolution games={history.matches} id={id} />
          <h3>Personal bests</h3>
          <div className="career-bests">
            {keys.map((key) => {
              const best = personalBest(games, id, key);
              if (!best) return <span key={key}>{events[key]} · —</span>;
              const { game } = best;
              const link = archiveLink(game, publishedReview);
              return (
                <a
                  key={key}
                  href={link.href}
                  title={link.label + " · " + formatMapName(game.map) + " · " + formatDate(game.finishedAt)}
                >
                  <img alt="" loading="lazy" src={mapPhoto(game.map)} />
                  <span>{events[key]} ↗</span>
                  <strong>{value(key, best.value)}</strong>
                  <small>{formatMapName(game.map)}</small>
                  <small>{link.label}</small>
                  <small>{recordDate.format(new Date(game.finishedAt))}</small>
                </a>
              );
            })}
          </div>
        </div>
        <div className="squad-rival">
          <header>
            <h2>Squad rivalry</h2>
            <select aria-label="Choose teammate" value={rival.steamId} onChange={(e) => select(e.target.value)}>
              {pairs.map((p) => (
                <option key={p.rival.steamId} value={p.rival.steamId}>
                  {p.rival.name}
                </option>
              ))}
            </select>
          </header>
          <div className="rival-tabs" role="group" aria-label="Rivalry stat">
            {keys.map((k) => (
              <button
                key={k}
                aria-pressed={stat === k}
                onClick={() => {
                  select(rival.steamId);
                  choose(k);
                }}
              >
                {events[k]}
              </button>
            ))}
          </div>
          <div className="faceoff" key={rival.steamId + stat} aria-live="polite">
            {[player, rival].map((p) => (
              <a key={p.steamId} href={"#player/" + p.steamId}>
                <img {...portrait(p)} alt="" />
                <span>
                  #{p.number} {p.name}
                </span>
              </a>
            ))}
            <div>
              {latest ? (
                <>
                  <small>
                    Higher {events[stat]} · Last {rounds.length} together
                  </small>
                  <strong>
                    {ahead} <em>–</em> {behind}
                  </strong>
                  <small>
                    {ties} {ties === 1 ? "tie" : "ties"}
                  </small>
                </>
              ) : (
                <small>No shared {events[stat]} data</small>
              )}
            </div>
          </div>
          {latest && (
            <section className="rival-race" key={stat + rival.steamId + "race"} aria-label="First to five">
              <div>
                <b>First to five · {events[stat]}</b>
                <span>
                  Sets {race.leftSets}–{race.rightSets}
                </span>
              </div>
              {[
                [player.name, race.left],
                [rival.name, race.right],
              ].map(([name, points]) => (
                <div key={name}>
                  <b>{name}</b>
                  <span>
                    {Array.from({ length: 5 }, (_, i) => (
                      <i key={i} data-lit={i < Number(points)} />
                    ))}
                  </span>
                  <b>{points}</b>
                </div>
              ))}
              <p>
                {race.left === 4 && race.right === 4
                  ? "Decider · next point wins"
                  : race.left === 4 || race.right === 4
                    ? "Set point · " + (race.left === 4 ? player.name : rival.name)
                    : race.streak >= 2
                      ? (race.leader > 0 ? player.name : rival.name) + " leads " + race.streak + " straight"
                      : "Next shared match · higher " + events[stat] + " scores"}
              </p>
              <small>{shared} shared results · ties score zero · five points resets the set</small>
            </section>
          )}
          {latest && (
            <div className="rival-series" role="group" aria-label="Shared matches, newest first">
              {rounds.map(({ game, a, b, lead }, i) => {
                const link = archiveLink(game, publishedReview);
                const label =
                  link.label +
                  " · " +
                  formatMapName(game.map) +
                  " · " +
                  formatDate(game.finishedAt) +
                  " · " +
                  events[stat] +
                  " " +
                  scoreline(stat, a, b);
                return (
                  <a
                    key={game.id}
                    href={link.href}
                    aria-label={label}
                    title={label}
                    data-lead={lead}
                    style={{ animationDelay: i * 28 + "ms" }}
                  >
                    {lead === 0 ? "=" : "#" + (lead > 0 ? player : rival).number}
                  </a>
                );
              })}
            </div>
          )}
          <footer>
            {latest && <span>Latest · {scoreline(stat, latest.a, latest.b)}</span>}
            <a href={"#compare/" + id + "/" + rival.steamId}>Compare ↗</a>
          </footer>
        </div>
      </section>
    </>
  );
}
