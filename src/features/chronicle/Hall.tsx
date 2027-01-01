import { useMemo } from "react";
import competition, { matchRounds } from "virtual:nupix-replay-competition";
import { archiveLink } from "../../data/hub";
import { publishedReview } from "../../replay/published";
import { formatLeetifyRating, formatMapName, formatDate } from "../../data/match-format";
import { mapPhoto, portrait } from "../../data/stage";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { players } from "../../data/players";
import { milestones, classicLineup } from "./history";
import "./chronicle.css";
export default function Hall({ games }: { games: Game[] }) {
  const records = useMemo(() => milestones(games, matchRounds, competition), [games]);
  const five = useMemo(() => classicLineup(games), [games]);
  return (
    <section className="nu-hall" aria-label="Record holders">
      <p>First to set each mark in available history. Comebacks and clutches need replay evidence.</p>
      {five && (
        <article className="nu-five">
          <small>Most played five · {five.list.length} scored matches</small>
          <div>
            {five.key.split("/").map((id) => {
              const p = players.find((v) => v.steamId === id)!;
              return <img key={id} {...portrait(p)} alt={p.name} title={p.name} />;
            })}
          </div>
          <a href={"#hub?tab=night&five=" + five.key.split("/").join(",")}>Bring back this lineup ↗</a>
        </article>
      )}
      {!records.length && <p>No eligible performances yet.</p>}
      {records.map(({ title, current, past }) => {
        const { player, game } = current[0];
        const value = (n: number) => (title === "Peak rating" ? formatLeetifyRating(n) : n);
        return (
          <article
            key={title}
            style={{
              backgroundImage: 'linear-gradient(100deg,#11191c 25%,#10191ed9),url("' + mapPhoto(game.map) + '")',
            }}
          >
            {player && <img {...portrait(player)} alt="" />}
            <small>{title}</small>
            <strong>{value(current[0].value)}</strong>
            <h2>{current.map((m) => m.player?.name ?? "Nupix").join(" + ")}</h2>
            <a href={archiveLink(game, publishedReview).href}>
              {formatMapName(game.map)} · {formatDate(game.finishedAt, "en-GB")} ↗
            </a>
            {!!past.length && (
              <details>
                <summary>Previous marks · {past.length}</summary>
                {past.map((v, i) => (
                  <a key={i} href={archiveLink(v.game, publishedReview).href}>
                    {v.player?.name ?? "Nupix"} · {value(v.value)} · {v.game.finishedAt.slice(0, 10)} ↗
                  </a>
                ))}
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}
