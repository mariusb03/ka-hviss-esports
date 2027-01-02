import { career, skill, placements } from "./progression";
import { divisions, type seasons } from "./ladder";
import { colors } from "./colors";
import "./progression.css";
type Seasons = ReturnType<typeof seasons>;
export function Progression({
  all,
  season,
  id,
  select,
}: {
  all: Seasons;
  season: Seasons[number];
  id: string;
  select: (month: string) => void;
}) {
  const { earned, peak, rp, history } = career(all, id);
  const rows = skill(season.board);
  const me = rows.find((r) => r.player.steamId === id)!;
  return (
    <div className="rk-history">
      <div>
        <strong>
          {me.player.name} · {earned} career RP earned
        </strong>
        <p>All positive gains across months, including points later lost.</p>
        {peak >= 0 && (
          <b key={id} style={{ color: colors[peak] }}>
            Peak · {divisions[peak]} {rp} RP
          </b>
        )}
      </div>
      {history.length > 0 && (
        <div className="rk-bars" aria-label="Monthly ladder positions" role="group">
          {history.map((h) => (
            <button
              type="button"
              key={h.month}
              aria-pressed={season.month === h.month}
              onClick={() => select(h.month)}
              style={{ color: colors[h.tier] }}
            >
              #{h.rank}
              <i style={{ height: 8 + 32 * (1 - (h.rank - 1) / rows.length) }} />
              {h.month.slice(2).replace("-", "/")}
            </button>
          ))}
        </div>
      )}
      <details>
        <summary>
          Skill standings · {me.score === null ? me.games + "/" + placements + " placements" : me.score + "/100"} ·{" "}
          {season.month}
        </summary>
        <p>
          Separate from monthly RP. Five rated Premier games to place. Start at 50. Average performance (±35 at ±10
          Leetify, capped) plus result (+15 win, 0 draw, −15 loss) over rated games and five neutral games. Tied
          leaders share the closed season award.
        </p>
        {rows.map((r) => (
          <div className="rk-skill" key={r.player.steamId}>
            <strong>{r.player.name}</strong>
            <span>{r.games} rated</span>
            <b>
              {season.closed && r.score !== null && r.score === rows[0].score ? "★ Skill MVP · " : ""}
              {r.score ?? "Placing"}
            </b>
          </div>
        ))}
      </details>
    </div>
  );
}
