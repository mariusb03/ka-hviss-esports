import { issue, weekOf } from "../../data/edition";
import { formatLeetifyRating as rating, formatMapName } from "../../data/match-format";
import { archiveLink, members } from "../../data/hub";
import { publishedReview } from "../../replay/published";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { portrait } from "../../data/stage";
import "./chronicle.css";
import { mapUpset } from "./history";
export function News({ games, pool, week }: { games: Game[]; pool: Game[]; week: string }) {
  const previous = new Date(Date.parse(week) - 7 * 86400000).toISOString().slice(0, 10);
  const before = issue(games.filter((g) => weekOf(g.finishedAt) === previous)).table;
  const board = issue(pool)
    .table.filter((p) => p.sample >= 2)
    .sort((a, b) => b.impact! - a.impact!);
  const rising = board
    .flatMap((p) => {
      const prior = before.find((q) => q.steamId === p.steamId && q.sample >= 2);
      return prior && p.impact! - prior.impact! >= 0.001 ? [{ p, gain: p.impact! - prior.impact! }] : [];
    })
    .sort((a, b) => b.gain - a.gain)[0];
  const chaos = pool
    .map((game) => ({ game, hits: members(game).reduce((sum, p) => sum + (p.flashbang_hit_friend ?? 0), 0) }))
    .sort((a, b) => b.hits - a.hits)[0];
  const surprise = mapUpset(games, pool);
  const [a, b] = board;
  return (
    <section className="nu-news" aria-label="Weekly newspaper">
      <div>
        <small>NUPIX / THE WEEKLY · {week}</small>
        <h3>
          {a
            ? a.name + " posts " + rating(a.impact) + " across " + a.sample + " rated matches"
            : "The week in review"}
        </h3>
        {a && b && (
          <a href={"#compare/" + a.steamId + "/" + b.steamId}>
            {a.name} vs {b.name} · {(Math.abs(a.impact! - b.impact!) * 100).toFixed(1)} points apart ↗
          </a>
        )}
        {rising && (
          <p>
            On the rise · {rising.p.name} gained {rating(rising.gain)} vs last week. Minimum two rated matches each
            week.
          </p>
        )}
        {surprise && (
          <a href={archiveLink(surprise.game, publishedReview).href}>
            Map upset · won on {formatMapName(surprise.game.map)} after winning {surprise.wins} of the previous{" "}
            {surprise.n} in this mode ↗
          </a>
        )}
        {chaos?.hits > 0 && (
          <a href={archiveLink(chaos.game, publishedReview).href}>
            Lights out · {chaos.hits} friendly flash hits on {formatMapName(chaos.game.map)} ↗
          </a>
        )}
      </div>
      {a && <img {...portrait(a)} alt="" />}
    </section>
  );
}
