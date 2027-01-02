import type { CSSProperties } from "react";
import archive from "virtual:nupix-dashboard-archive";
import { matchSummary, matchTeams, type TeamMatch } from "../../data/team-match";
import { mapLabel, formatDate } from "../../data/match-format";
import { players } from "../../data/players";
import { mapPhoto, portrait } from "../../data/stage";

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
    <section className="od-panel form-summary" aria-label="Recent results">
      <div className="od-hdr">
        <h3>Recent results</h3>
        <span className="od-mint form-rate">
          <strong>{scored ? Math.round((100 * wins) / scored) + "%" : "—"}</strong> W
          <span className="sr-only">
            {" "}
            · {scored} of {items.length} scored
          </span>
        </span>
      </div>
      <div className="od-form form-run" role="group" aria-label="Round margins, newest first">
        {items.map((g, i) => (
          <button
            key={g.id}
            aria-pressed={selected === g.id}
            data-form={g.outcome}
            aria-label={g.map + " " + g.score + " · " + g.date + " · " + g.outcome + " · Round margin " + g.delta}
            title={g.date + " · " + g.map + " " + g.score}
            onClick={() => select(g.id)}
            style={{ animationDelay: i * 0.08 + "s" }}
          >
            {g.outcome === "Unknown" ? "?" : g.outcome[0]}
            <b className="sr-only">{g.delta}</b>
          </button>
        ))}
      </div>
      <div className="result-picks">
        {items.slice(0, 4).map((g) => (
          <button className="od-item" key={g.id} onClick={() => select(g.id)} aria-pressed={selected === g.id}>
            <img src={g.image} alt="" />
            <span>
              {g.map}
              <small>{g.date.split(",")[0]}</small>
            </span>
            <span className="od-end od-number" data-form={g.outcome}>
              {g.score}
            </span>
          </button>
        ))}
      </div>
      <p>
        <a className="od-mint" href="#matches">
          All matches&emsp;↗
        </a>
        <button
          popoverTarget="match-actions"
          aria-label="Match actions"
          title="Match recap, scoreboard and session report"
        >
          •••
        </button>
      </p>
    </section>
  );
}
export function Moment({ id }: { id: string }) {
  const match = archive.moments[id],
    clip = match ?? archive.fallback;
  if (!clip) return null;
  const player = players.find((p) => p.name.toLowerCase() === clip.player.toLowerCase());
  return (
    <a
      className="od-clip moment-panel"
      href={clip.href}
      style={{ "--scene": "url(" + (clip.posterSrc || mapPhoto(clip.map)) + ")" } as CSSProperties}
    >
      <div className="od-bg" />
      {player && <img className="od-photo" {...portrait(player)} alt="" />}
      <div className="od-in">
        <small>
          ▶&emsp;
          {match ? (
            "Moment of the match"
          ) : (
            <>
              Latest highlight<span className="sr-only"> · another match</span>
            </>
          )}
        </small>
        <span className="od-play">▶</span>
        <div>
          <h2>
            {clip.player}{" "}
            <span className="od-gold">
              /{" "}
              {clip.title
                .split(" · ")
                .at(-1)
                ?.replace(/(\d+) kills?$/, "$1K")}
            </span>
          </h2>
          <p>
            {mapLabel(clip.map ?? "")}&emsp;·&emsp;Round {clip.round}
          </p>
        </div>
      </div>
    </a>
  );
}
