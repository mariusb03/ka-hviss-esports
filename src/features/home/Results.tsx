import type { CSSProperties } from "react";
import archive from "virtual:nupix-dashboard-archive";
import { matchSummary, matchTeams, type TeamMatch } from "../../data/team-match";
import { mapLabel, formatDate } from "../../data/match-format";
import { mapPhoto } from "../../data/stage";
import ClipPreview from "../../components/ClipPreview";
export function Results({
  form,
  selected,
  select,
}: {
  form: TeamMatch[];
  selected: string;
  select: (id: string) => void;
}) {
  const items = form.map((g) => {
    const { main, opponent, outcome } = matchTeams(g);
    const margin = main && opponent ? main.score - opponent.score : null;
    const score = matchSummary(g).score;
    return {
      id: g.id,
      map: mapLabel(g.map_name),
      image: mapPhoto(g.map_name),
      date: formatDate(g.finished_at),
      outcome,
      score,
      delta: margin === null ? "—" : (margin > 0 ? "+" : "") + margin,
    };
  });
  const scored = items.filter((g) => g.outcome !== "Unknown").length;
  const wins = items.filter((g) => g.outcome === "Win").length;
  return (
    <section className="recent-panel form-summary" aria-label="Recent results">
      <header>
        <h2>Recent results</h2>
        <a href="#matches">All matches ↗</a>
      </header>
      <div className="form-rate">
        <strong>{scored ? Math.round((100 * wins) / scored) + "%" : "—"}</strong> win rate · {scored} of{" "}
        {items.length} scored
      </div>
      <div className="form-run" role="group" aria-label="Round margins, newest first">
        {items.map((g, i) => {
          const title =
            (i === 0 ? "Latest · " : "") +
            g.map +
            " " +
            g.score +
            " · " +
            g.date +
            " · " +
            g.outcome +
            " · Round margin " +
            g.delta;
          return (
            <button
              key={g.id}
              aria-pressed={selected === g.id}
              onClick={() => select(g.id)}
              style={{ "--beat": i } as CSSProperties}
              title={title}
              aria-label={title}
              data-form={g.outcome}
            >
              {g.outcome === "Unknown" ? "?" : g.outcome[0]}
              <b>{g.delta}</b>
            </button>
          );
        })}
      </div>
      <div className="result-picks">
        {items.slice(0, 3).map((g) => (
          <button key={g.id} data-form={g.outcome} onClick={() => select(g.id)} aria-pressed={selected === g.id}>
            <img src={g.image} alt="" />
            <span>
              {g.map}
              <small>{g.date}</small>
            </span>
            <b>{g.score}</b>
            <em>{g.outcome}</em>
          </button>
        ))}
      </div>
    </section>
  );
}
export function Moment({ id }: { id: string }) {
  const match = archive.moments[id];
  const clip = match ?? archive.fallback;
  if (!clip) return null;
  return (
    <a className="moment-panel" href={clip.href}>
      <ClipPreview clip={clip} />
      <div>
        <small>{match ? "Moment of the match" : "Latest highlight · another match"}</small>
        <h2>{clip.title}</h2>
        <span>
          {mapLabel(clip.map ?? "")} · Round {clip.round}
        </span>
      </div>
      <strong>▶ Watch clip</strong>
    </a>
  );
}
