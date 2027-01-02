import type { TeamMatch } from "../../data/team-match";
import { players } from "../../data/players";
import { mapLabel } from "../../data/match-format";

export function Radar() {
  return (
    <div aria-hidden="true" className="tactical-field">
      {["mirage", "dust2"].map((map) => (
        <div className="radar-scope" key={map}>
          <img alt="" src={"/replay-maps/" + map + ".png"} />
          <svg viewBox="0 0 600 600" fill="none" stroke="currentColor">
            <circle cx="300" cy="300" r="278" strokeWidth="6" strokeDasharray="1 7" />
            <path d="M300 0V600M0 300H600M90 90L510 510M90 510L510 90" />
            <path
              className="route-line"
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
                <circle className="ping" r="7" style={{ animationDelay: -i * 0.6 + "s" }} />
              </g>
            ))}
          </svg>
        </div>
      ))}
    </div>
  );
}
export function MatchFeedStrip({
  game,
  paused,
  toggle,
  restart,
}: {
  game: TeamMatch;
  paused: boolean;
  toggle: () => void;
  restart: () => void;
}) {
  const entries = players.flatMap((player) => {
    const line = game.stats.find((s) => s.steam64_id === player.steamId);
    if (!line) return [];
    const facts = [
      line.total_kills != null ? line.total_kills + " K" : null,
      line.dpr != null ? Math.round(line.dpr) + " ADR" : null,
    ].filter(Boolean);
    return facts.length
      ? [
          <span key={player.steamId}>
            {player.name} <b>{facts.join(" · ")}</b>
          </span>,
        ]
      : [];
  });
  return (
    <div className="match-feed">
      <strong>{mapLabel(game.map_name)}</strong>
      <div className="feed-window">
        <div className="feed-loop">
          {[false, true].map((copy) => (
            <div aria-hidden={copy} key={String(copy)}>
              {entries.length ? entries : <span>Awaiting player stats</span>}
            </div>
          ))}
        </div>
      </div>
      <div className="fx-actions">
        <button type="button" aria-label="Replay intro" title="Replay intro" onClick={restart}>
          ↻
        </button>
        <button type="button" onClick={toggle}>
          {paused ? "Resume FX" : "Pause FX"}
        </button>
      </div>
    </div>
  );
}
