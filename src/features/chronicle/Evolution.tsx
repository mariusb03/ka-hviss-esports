import { useMemo, useState } from "react";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { archiveLink } from "../../data/hub";
import { publishedReview } from "../../replay/published";
import { formatLeetifyRating as rating } from "../../data/match-format";
import { eras } from "./history";
import "./chronicle.css";
export function Evolution({ games, id }: { games: Game[]; id: string }) {
  const { windows, prime } = useMemo(() => eras(games, id), [games, id]);
  const [pos, move] = useState<number>();
  if (!windows.length) return <p>Career timeline unlocks after five rated matches.</p>;
  const index = Math.min(pos ?? windows.length - 1, windows.length - 1);
  const w = windows[index];
  return (
    <section className="nu-era" aria-label="Player evolution">
      <h3>Player evolution</h3>
      <p>Five rated games at a time · all modes · average Leetify</p>
      <div>
        {[
          ["Debut", 0],
          ["Prime", prime],
          ["Current", windows.length - 1],
        ].map(([name, i]) => (
          <button key={name} aria-pressed={index === Number(i)} onClick={() => move(Number(i))}>
            {name} <b>{rating(windows[Number(i)].rating)}</b>
          </button>
        ))}
      </div>
      <p>
        {windows.length + 4} rated games ·{" "}
        {windows.length + 4 >= 100
          ? "Century club"
          : windows.length + 4 >= 50
            ? "50 games reached"
            : windows.length + 4 >= 10
              ? "First ten complete"
              : "First five complete"}
      </p>
      <input
        type="range"
        aria-label="Rated game window"
        min={0}
        max={windows.length - 1}
        disabled={windows.length === 1}
        value={index}
        onChange={(e) => move(+e.target.value)}
      />
      <article key={index}>
        <b>
          {rating(w.rating)} · {w.first.finishedAt.slice(0, 10)} → {w.last.finishedAt.slice(0, 10)}
        </b>
        <p>
          {w.adr?.toFixed(1) ?? "—"} ADR · {w.flash?.toFixed(1) ?? "—"} flash assists ·{" "}
          {w.trades?.toFixed(1) ?? "—"} trades per game
        </p>
        {w.flash != null && w.trades != null && (
          <p>
            {w.flash > w.trades
              ? "More flash assists than trades"
              : w.trades > w.flash
                ? "More trades than flash assists"
                : "Equal trades and flash assists"}{" "}
            in this stretch.
          </p>
        )}
        <a href={archiveLink(w.last, publishedReview).href}>Open game {index + 5} ↗</a>
      </article>
    </section>
  );
}
