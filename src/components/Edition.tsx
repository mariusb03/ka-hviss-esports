import { News } from "../features/chronicle";
import { SquadGoals } from "../features/arcade";
import { useState } from "react";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import { issue, weekOf } from "../data/edition";
import { filterLeaderboardMatches, premierSeasonForMatch } from "../data/leaderboard-periods";
import { highlightLibrary } from "../replay/videos";
import { compareHighlightQuality } from "../replay/highlight-quality";
import { isReverseClip } from "../replay/video-format";
import { favoriteKey } from "./useFavorites";
import { mapPhoto, portrait } from "../data/stage";
import { formatMapName } from "../data/match-format";
import { ids, won } from "../data/hub";
import { Channel } from "./Channel";
export default function Edition({ games, season }: { games: Game[]; season: boolean }) {
  const [today] = useState(() => weekOf(new Date().toISOString()));
  const choices = [
    ...new Set(
      season
        ? games.flatMap((g) => {
            const n = premierSeasonForMatch(g);
            return n ? [String(n)] : [];
          })
        : [
            today,
            new Date(Date.parse(today) - 7 * 86400000).toISOString().slice(0, 10),
            ...games.map((g) => weekOf(g.finishedAt)).filter((w) => w && w <= today),
          ],
    ),
  ].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const [key, choose] = useState("");
  const latestWeek = !season && choices.find((week) => games.some((game) => weekOf(game.finishedAt) === week));
  const current = key || latestWeek || choices[0];
  const pool = season
    ? filterLeaderboardMatches(games, "", Number(current))
    : games.filter((g) => weekOf(g.finishedAt) === current);
  const { table, wins, scored } = issue(pool);
  const refs = new Set(pool.flatMap(ids));
  const clips = highlightLibrary
    .filter((c) => refs.has(c.matchId) && !isReverseClip(c))
    .sort(compareHighlightQuality);
  const close = pool
    .filter(won)
    .sort((a, b) => a.teamScore![0] - a.teamScore![1] - (b.teamScore![0] - b.teamScore![1]))[0];
  const [play, run] = useState(false);
  const awards = [
    ["Impact", "impact"],
    ["Playmaker", "flashes"],
    ["MVP medals", "mvps"],
    ["Eliminations", "kills"],
  ] as const;
  const min = season ? 5 : 2;
  return (
    <section className="edition">
      <label>
        {season ? "Premier season" : "Monday · UTC"}{" "}
        <select
          value={current}
          onChange={(e) => {
            choose(e.target.value);
            run(false);
          }}
        >
          {choices.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {!season && !key && current && current !== today && (
        <p className="week-fallback">No games this week. Showing the latest week with matches.</p>
      )}
      {!season && current && !!pool.length && <News games={games} pool={pool} week={current} />}
      {!season && current && (
        <div className="arc">
          <SquadGoals key={current} edition={current} games={games} />
        </div>
      )}
      {!pool.length ? (
        <p>No games yet. Choose another edition.</p>
      ) : (
        <>
          <header
            key={current}
            className="issue-cover"
            style={{
              backgroundImage:
                "linear-gradient(90deg,#06151efc,#06151e88),url(" + mapPhoto((close ?? pool[0]).map ?? "") + ")",
            }}
          >
            <div className="issue-lineup" aria-hidden="true">
              {table
                .filter((p) => p.n > 0)
                .sort((a, b) => b.n - a.n)
                .slice(0, 3)
                .map((p) => (
                  <img key={p.steamId} {...portrait(p)} alt="" />
                ))}
            </div>
            <small>
              {season
                ? "SEASON " + current
                : current +
                  " – " +
                  new Date(Date.parse(current) + 6 * 86400000).toISOString().slice(0, 10) +
                  " UTC"}{" "}
              / {pool.length} matches
            </small>
            <h2>
              {wins} {wins === 1 ? "win" : "wins"} from {scored} scored {scored === 1 ? "game" : "games"}
            </h2>
            {close && (
              <a href={"#review-" + close.id}>
                Closest win · {formatMapName(close.map)} {close.teamScore?.join("–")} ↗
              </a>
            )}
          </header>
          <h3>{season ? "Season awards" : "Team of the week"}</h3>
          <p>
            Impact uses mean Leetify × 100 with at least {min} rated matches. Other awards count recorded totals.
          </p>
          <div className="winners">
            {awards.map(([title, k]) => {
              const eligible = table.filter((p) => (k === "impact" ? p.sample >= min : p[k] > 0));
              const high = Math.max(...eligible.map((p) => p[k]!));
              return (
                <article key={k}>
                  <small>{title}</small>
                  {!eligible.length && <p>More games needed</p>}
                  {eligible
                    .filter((p) => p[k] === high)
                    .map((p) => (
                      <a href={"#player/" + p.steamId} key={p.steamId}>
                        <img {...portrait(p)} alt="" />
                        <strong>{p.name}</strong> {k === "impact" ? (high * 100).toFixed(2) : high} ·{" "}
                        {k === "impact" ? p.sample : p.n} games
                      </a>
                    ))}
                </article>
              );
            })}
          </div>
          {clips.length > 0 && (
            <>
              <div className="pills">
                <button onClick={() => run(!play)}>
                  {play ? "Close reel" : "Watch top " + Math.min(8, clips.length)}
                </button>
                <a href={"#highlights/" + favoriteKey(clips[0])}>Play of the period · {clips[0].player} ↗</a>
              </div>
              {play && <Channel clips={clips.slice(0, 8)} />}
            </>
          )}
          <details>
            <summary>Results · {pool.length}</summary>
            {pool.map((g) => (
              <a className="issue-game" key={g.id} href={"#review-" + g.id}>
                {g.finishedAt.slice(0, 10)} · {formatMapName(g.map)} · {g.teamScore?.join("–") ?? "Unscored"}
              </a>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
