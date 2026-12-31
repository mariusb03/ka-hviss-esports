import { useMemo, useState } from "react";
import type { TeamHistory } from "../../../data/team-history";
import { players, type Player } from "../../../data/players";
import { portrait, mapPhoto } from "../../../data/stage";
import { ids } from "../../../data/hub";
import { publishedReview } from "../../../replay/published";
import Nemesis from "../../../components/Nemesis";
import { dna } from "./dna";
import "./dna.css";

function point(i: number, r: number) {
  const a = (i * Math.PI) / 3;
  return [170 + r * Math.sin(a), 137 - r * Math.cos(a)];
}
const hex = (r: number) => Array.from({ length: 6 }, (_, i) => point(i, r)).join(" ");
const fmt = (v?: number) => (v == null ? "—" : v.toFixed(1));

export function PlayerDNA({
  history,
  player,
  rival,
  select,
}: {
  history: TeamHistory;
  player: Player;
  rival: Player;
  select: (id: string) => void;
}) {
  const id = player.steamId;
  const { pool, me, axes, best, duos } = useMemo(() => dna(history.matches, id), [history, id]);
  const [past, switchEra] = useState(false);
  const [active, focus] = useState(best ? axes.indexOf(best) : 0);
  const other = past ? me.prior : pool.find((p) => p.id === rival.steamId)!.current;
  const against = past ? "Previous 20" : rival.name;
  const trait = axes[active],
    ref = other[active];
  const delta =
    trait.value == null || ref.value == null ? null : Number(fmt(trait.value)) - Number(fmt(ref.value));
  const duo = duos[0];
  const demo = me.played.find((g) => ids(g).some((k) => publishedReview(k)));
  const scale = (i: number, v: number) => v / Math.max(axes[i].peak, other[i].value ?? 0, 0.00001);
  return (
    <section id="player-dna" className="dna" aria-label="Player DNA">
      <div className="dna-id">
        <img className="dna-map" alt="" src={mapPhoto(me.played[0]?.map ?? "de_mirage")} />
        <strong aria-hidden="true">{player.number}</strong>
        <img className="dna-photo" {...portrait(player)} alt="" />
        <div>
          <small>Player DNA / {player.name}</small>
          <h2>{best?.role ?? "Unranked"}</h2>
          {best ? (
            <span>
              {best.label} · #{best.rank} of {best.total} in squad
            </span>
          ) : (
            <span>Needs 5 games each from 3 players</span>
          )}
        </div>
      </div>
      <div className="dna-chart">
        <div className="dna-switch">
          <select
            aria-label="DNA opponent"
            value={rival.steamId}
            onChange={(e) => {
              select(e.target.value);
              switchEra(false);
            }}
          >
            {players
              .filter((p) => p.steamId !== id)
              .map((p) => (
                <option key={p.steamId} value={p.steamId}>
                  {p.name}
                </option>
              ))}
          </select>
          <button aria-pressed={!past} onClick={() => switchEra(false)}>
            Rival
          </button>
          <button aria-pressed={past} onClick={() => switchEra(true)}>
            Previous 20
          </button>
        </div>
        <svg viewBox="0 0 340 274" aria-hidden="true">
          {[25, 50, 75, 100].map((r) => (
            <polygon key={r} points={hex(r)} fill="none" stroke="#38505e" />
          ))}
          {axes.map((a, i) => {
            const [x, y] = point(i, 100),
              [tx, ty] = point(i, 121);
            return (
              <g key={a.label}>
                <path d={"M170 137L" + x + " " + y} stroke={active === i ? "var(--personal)" : "#38505e"} />
                <text
                  x={tx}
                  y={ty + 4}
                  fill={active === i ? "var(--personal)" : "#dae9ef"}
                  fontSize="13"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  {a.label}
                </text>
              </g>
            );
          })}
          {[other, me.current].map((series, j) => {
            const points = series.flatMap(({ value }, i) =>
              value == null ? [] : [point(i, 100 * scale(i, value))],
            );
            return (
              <g key={against + j} className="dna-shape" color={j ? "var(--personal)" : "#ffae7e"}>
                {points.length === 6 && (
                  <polygon
                    points={points.join(" ")}
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeDasharray={j ? undefined : "5 4"}
                    fill="currentColor"
                    fillOpacity={j ? 0.22 : 0.06}
                  />
                )}
                {points.map(([x, y], i) => (
                  <circle key={i} cx={x} cy={y} r={j ? 3 : 5} fill="currentColor" />
                ))}
              </g>
            );
          })}
        </svg>
        <small>
          Solid · {player.name} / <span>Dashed · {against}</span>
        </small>
      </div>
      <div className="dna-stats">
        <small>Last {Math.min(20, me.played.length)} scored games · Select a trait</small>
        {axes.map((a, i) => (
          <button key={a.label} aria-pressed={i === active} onClick={() => focus(i)}>
            <b>{a.label}</b>
            <span>{fmt(a.value)}</span>
            <i key={against}>
              {[a.value, other[i].value].map((v, j) => (
                <em key={j} style={{ width: 100 * scale(i, v ?? 0) + "%" }} />
              ))}
            </i>
            <span>{fmt(other[i].value)}</span>
          </button>
        ))}
        <div aria-live="polite">
          <b>{trait.unit}</b>{" "}
          {delta != null && (
            <strong>
              {" "}
              · {delta > 0 ? "+" : ""}
              {fmt(delta)}
              {active === 4 ? " pp" : ""}
            </strong>
          )}
          <p>
            {trait.value == null
              ? "Need 5 games"
              : "#" + trait.rank + " of " + trait.total + " · " + trait.n + " games"}{" "}
            · {against} {ref.value == null ? "needs 5 games" : "(" + ref.n + " games)"}
          </p>
          {trait.value != null && <p>{trait.tip}</p>}
        </div>
      </div>
      <footer>
        <a href={"#hub?tab=ranked&contender=" + id}>Ranked seasons ↗</a>
        {duo && (
          <a href={"#hub?tab=builder&five=" + id + "," + duo.player.steamId}>
            <img {...portrait(duo.player)} alt="" />
            Top duo · {duo.player.name} · {duo.wins}/{duo.n} wins ↗
          </a>
        )}
        {demo && <a href={"#hub?tab=maps&five=" + id + "&layer=positions"}>Explore positions ↗</a>}
        <details>
          <summary>How it works</summary>Each player’s last 20 scored games vs their previous 20 or a teammate’s
          recent form. Wingman and split squads excluded. At least five results per trait. Spokes scale to the
          highest displayed or current squad value. The title uses the strongest ratio to the squad average across
          at least three players. Duos use up to 20 shared games, minimum five, with two virtual wins and two
          losses for ranking only.
        </details>
        {(history.incomplete || !history.live) && <span>Limited history · results may change</span>}
        {demo && <Nemesis games={me.played} id={id} />}
      </footer>
    </section>
  );
}
