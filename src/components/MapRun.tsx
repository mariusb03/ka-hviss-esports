import { mapRun } from "../data/map-run";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";
import { mapLabel, formatDate } from "../data/match-format";
import "./MapRun.css";
export function MapRun({ games, game, id, name }: { games: Game[]; game: Game; id: string; name: string }) {
  const run = mapRun(games, game, id);
  if (!run) return null;
  const { previous, values, label } = run;
  return (
    <aside className="map-run" aria-label="Recorded map form">
      <strong>
        {label} · {name} on {mapLabel(game.map!)}
      </strong>
      <span>
        Scored games in this mode →{" "}
        {values.map((v, i) => (
          <b key={i} data-outcome={v}>
            {v}{" "}
          </b>
        ))}
      </span>
      <a href={"#review-" + previous.id + "/stats?player=" + id}>
        Previous · {formatDate(previous.finishedAt, "en-GB")} · {previous.teamScore!.join("–")} ↗
      </a>
    </aside>
  );
}
