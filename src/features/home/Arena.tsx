import archive from "virtual:nupix-dashboard-archive";
import type { TeamMatch } from "../../data/team-match";
import { players } from "../../data/players";
import { matchSummary } from "../../data/team-match";
import { mapLabel, formatLeetifyRating } from "../../data/match-format";

export function Radar() {
  return (
    <div aria-hidden="true" className="od-field">
      {["mirage", "dust2"].map((map) => (
        <div className={"od-scope" + (map === "dust2" ? " od-east" : "")} key={map}>
          <img alt="" src={"/replay-maps/" + map + ".png"} />
          <div className="od-sweep" />
          <svg viewBox="0 0 600 600" fill="none" stroke="currentColor">
            {[44, 92, 140, 188, 236, 284].map((r) => (
              <circle key={r} opacity=".38" cx="300" cy="300" r={r} />
            ))}
            <circle cx="300" cy="300" r="278" strokeWidth="6" strokeDasharray="1 7" />
            <path d="M300 0V600M0 300H600M90 90L510 510M90 510L510 90" />
            <path
              className="od-route"
              d="M128 143l70 22 75 96 65 107 14 100 103 20"
              strokeWidth="2"
              strokeDasharray="5 6"
            />
            {[
              [128, 143],
              [198, 165],
              [273, 261],
              [338, 368],
              [352, 468],
              [455, 488],
            ].map(([x, y], i) => (
              <g key={x} transform={`translate(${x} ${y})`} fill={i % 3 ? "currentColor" : "#ffcf60"}>
                <circle r="5" />
                <circle className="od-ping" r="7" style={{ animationDelay: -i * 0.6 + "s" }} />
              </g>
            ))}
          </svg>
        </div>
      ))}
      <div className="od-coord">A&emsp;/&emsp;MIRAGE</div>
      <div className="od-coord od-rightside">B&emsp;/&emsp;DUST II</div>
    </div>
  );
}
export function MatchFeedStrip({ game, form }: { game: TeamMatch; form: TeamMatch[] }) {
  const squad = players.flatMap((p) => {
    const line = game.stats.find((s) => s.steam64_id === p.steamId);
    return line ? [{ name: p.name, line }] : [];
  });
  const best = (field: "total_kills" | "dpr" | "leetify_rating") => {
    const samples = squad.flatMap((p) => (p.line[field] != null ? [p.line[field]] : []));
    if (field !== "total_kills" && samples.length < 2) return null;
    const value = Math.max(...samples);
    return Number.isFinite(value)
      ? {
          value,
          names: squad
            .filter((p) => p.line[field] === value)
            .map((p) => p.name)
            .join(" & "),
        }
      : null;
  };
  const kills = best("total_kills"),
    adr = best("dpr"),
    rating = best("leetify_rating");
  const clip = archive.moments[game.id] ?? archive.fallback;
  const results = form.map((g) => matchSummary(g).outcome);
  const facts = (
    <>
      {kills && (
        <>
          {kills.names}{" "}
          <span className="od-gold">
            {kills.value} kills{kills.names.includes(" & ") ? " each" : ""}
          </span>
          <b>///</b>
        </>
      )}
      {adr && (
        <>
          Highest ADR{" "}
          <span className="od-mint">
            {adr.names}&emsp;{adr.value.toFixed(1)}
          </span>
          <b>///</b>
        </>
      )}
      {rating && (
        <>
          Best rating{" "}
          <span className="od-mint">
            {rating.names}&emsp;{formatLeetifyRating(rating.value)}
          </span>
          <b>///</b>
        </>
      )}
      Last {form.length}
      <span className="od-gold">
        {results.filter((o) => o === "Win").length} wins&emsp;{results.filter((o) => o === "Loss").length} losses
      </span>
      <b>///</b>
      {clip ? (
        <>
          {archive.moments[game.id] && game.id !== form[0]?.id ? "Match clip" : "Latest clip"}
          <span className="od-mint">
            {clip.player}&emsp;
            {clip.title
              .split(" · ")
              .at(-1)
              ?.replace(/(\d+) kills?$/, "$1K")}{" "}
            on {mapLabel(clip.map ?? "")}
          </span>
        </>
      ) : (
        <>
          {mapLabel(game.map_name)}
          <span className="od-mint">{matchSummary(game).score}</span>
        </>
      )}
      <b>///</b>
    </>
  );
  return (
    <div className="od-ticker">
      <div className="od-rail">
        {[false, true].map((copy) => (
          <div key={String(copy)} aria-hidden={copy}>
            <em>✦&emsp;Match feed</em>
            <b>/</b>
            {facts}
          </div>
        ))}
      </div>
    </div>
  );
}
