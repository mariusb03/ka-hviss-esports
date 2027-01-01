import { useRef, useState } from "react";
import { players } from "../../data/players";
import { mapPhoto, portrait } from "../../data/stage";
import { mapLabel } from "../../data/match-format";
import { pct } from "../../data/hub";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { briefing, strategy, type SideRecord } from "./strategy";
import "./veto.css";

function seed() {
  const ids = new URLSearchParams(location.hash.split("?")[1]).get("five")?.split(",") ?? [];
  return [...new Set(ids)].filter((id) => players.some((p) => p.steamId === id)).slice(0, 5);
}
function art(map: string) {
  const src = mapPhoto(map);
  return src === "/nupix-icon.webp" ? <div className="veto-radar" aria-hidden="true" /> : <img src={src} alt="" />;
}
export default function MapVeto({
  games,
  maps,
  map,
  select,
  sides,
}: {
  games: Game[];
  maps: string[];
  map: string;
  select: (m: string) => void;
  sides: SideRecord[];
}) {
  const [team, setTeam] = useState(seed);
  const [open, show] = useState(team.length > 0);
  const [pool, setPool] = useState(() => maps.slice(0, 7));
  const [bans, setBans] = useState<string[]>([]);
  const [editing, edit] = useState(false);
  const panel = useRef<HTMLElement>(null);
  if (!open)
    return (
      <button className="surface-button" onClick={() => show(true)}>
        Start map veto ↗
      </button>
    );
  if (maps.length < 2) return <p>Veto needs two recorded maps. You can still study this map below.</p>;
  const { remaining, cards, protect, avoid, decider } = strategy(games, team, pool, bans);
  const five = team.length === 5;
  const lineup = team.map((id) => players.find((p) => p.steamId === id)!);
  const ready = !!decider && five;
  const final = cards.find((c) => c.map === decider);
  function ban(m: string, keyboard: boolean) {
    const next = remaining.filter((v) => v !== m);
    if (!five || !next.length || !remaining.includes(m)) return;
    setBans([...bans, m]);
    if (next.length === 1) {
      select(next[0]);
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView({ block: "start" });
    } else if (keyboard) {
      const index = pool.indexOf(m);
      const target = next.find((v) => pool.indexOf(v) > index) ?? next[0];
      panel.current?.querySelectorAll<HTMLButtonElement>(".veto-grid button")[pool.indexOf(target)]?.focus();
    }
  }
  return (
    <section className="veto" aria-label="Map veto" tabIndex={-1} ref={panel}>
      <header>
        <div>
          <small>NUPIX / BO1 · Local simulation</small>
          <h2 role="status">
            {ready
              ? "Match ready"
              : !five
                ? "Choose your five"
                : editing
                  ? "Choose the map pool"
                  : pool.length < 2
                    ? "Add more maps"
                    : `Ban ${bans.length + 1} of ${pool.length - 1}`}
          </h2>
        </div>
        {bans.length > 0 ? (
          <>
            <button onClick={() => setBans(bans.slice(0, -1))}>Undo ban</button>
            <button onClick={() => setBans([])}>Reset veto</button>
          </>
        ) : (
          <button onClick={() => edit(!editing)} disabled={editing && pool.length < 2}>
            {editing ? "Done" : "Edit pool"} · {pool.length}
          </button>
        )}
      </header>
      {!ready && (
        <>
          <div className="veto-squad">
            <strong>Simulate a veto · {team.length}/5</strong>
            {(five ? lineup : players).map((p) => (
              <button
                key={p.steamId}
                disabled={!!bans.length}
                aria-pressed={team.includes(p.steamId)}
                onClick={() =>
                  setTeam(team.includes(p.steamId) ? team.filter((id) => id !== p.steamId) : [...team, p.steamId])
                }
              >
                <img {...portrait(p)} alt="" />
                {p.name}
              </button>
            ))}
          </div>
          {editing ? (
            <div className="veto-tools">
              <p>
                Choose at least two maps from the archive. The default pool uses the seven most recently seen maps.
              </p>
              {maps.map((m) => (
                <button
                  key={m}
                  aria-pressed={pool.includes(m)}
                  onClick={() => setPool(pool.includes(m) ? pool.filter((v) => v !== m) : [...pool, m])}
                >
                  {mapLabel(m)}
                </button>
              ))}
            </div>
          ) : (
            five &&
            pool.length > 1 && (
              <>
                <div className="veto-intel">
                  {protect && avoid ? (
                    <>
                      <strong>
                        Keep {mapLabel(protect.map)} · {Math.round(protect.score * 100)} pts
                      </strong>
                      <span>
                        Consider banning {mapLabel(avoid.map)} · {Math.round(avoid.score * 100)} pts
                      </span>
                    </>
                  ) : (
                    <span>No clear edge. Compare maps with at least three shared games.</span>
                  )}
                  <details>
                    <summary>How scoring works</summary>
                    <p>
                      Points weight up to 20 shared games per map by lineup size and recency, starting with two
                      wins and two losses. At least two teammates must have played together. Recommendations need
                      two distinct scores with three games each. Fewer than five full-lineup games means limited
                      evidence.
                    </p>
                  </details>
                </div>
                <div className="veto-grid">
                  {pool.map((m) => {
                    const c = cards.find((v) => v.map === m)!;
                    const n = bans.indexOf(m);
                    return (
                      <button
                        key={m}
                        disabled={n >= 0}
                        data-keep={protect?.map === m}
                        aria-label={
                          (n >= 0 ? "Banned " : "Ban ") +
                          mapLabel(m) +
                          " · " +
                          (c.n ? Math.round(c.score * 100) + " points" : "Unrated") +
                          " · " +
                          c.n +
                          " shared, " +
                          c.full +
                          " full five" +
                          (protect?.map === m ? " · Keep" : avoid?.map === m ? " · Suggested ban" : "")
                        }
                        onClick={(e) => ban(m, e.detail === 0)}
                      >
                        {art(m)}
                        <small>
                          {n >= 0
                            ? "OUT / " + (n + 1)
                            : protect?.map === m
                              ? "★ Keep"
                              : avoid?.map === m
                                ? "Ban tip"
                                : c.full >= 5
                                  ? "Full sample"
                                  : "Limited"}
                        </small>
                        <b>{mapLabel(m)}</b>
                        <span>{c.n ? Math.round(c.score * 100) + " pts" : "Unrated"}</span>
                        <span>
                          {c.n} shared · {c.full} full
                        </span>
                        <strong>{n >= 0 ? "BANNED" : "× BAN"}</strong>
                      </button>
                    );
                  })}
                </div>
              </>
            )
          )}
        </>
      )}
      {ready && final && (
        <div className="veto-final">
          {art(final.map)}
          <small>
            Decider · {final.n} shared games · {final.full} full five
          </small>
          <h3>{mapLabel(final.map)}</h3>
          <div className="veto-line">
            {lineup.map((p) => (
              <div key={p.steamId}>
                <img {...portrait(p)} alt="" />
                {p.name}
              </div>
            ))}
          </div>
          {map === decider ? (
            <>
              <strong>
                {sides.length ? "Recent team rounds" : "No recorded team rounds"}
                {sides.map((s) => " · " + s.side + " " + pct(s.wins, s.rounds) + " (" + s.rounds + ")")}
              </strong>
              <p>{briefing(sides)}</p>
            </>
          ) : (
            <button onClick={() => select(final.map)}>Restore decider intel</button>
          )}
          <button
            onClick={() => {
              select(final.map);
              document.getElementById("map-intel")?.scrollIntoView();
            }}
          >
            Study {mapLabel(final.map)} ↓
          </button>
          <a
            className="surface-button"
            href={"#hub?tab=maps&map=" + encodeURIComponent(final.map) + "&five=" + team.join(",")}
          >
            Tactical Map Room ↗
          </a>
          <a
            className="surface-button"
            href={"#hub?tab=night&five=" + team.join(",") + "&map=" + encodeURIComponent(final.map)}
          >
            Match Night HQ ↗
          </a>
        </div>
      )}
      {!!bans.length && <p aria-live="polite">Banned · {bans.map(mapLabel).join(" → ")}</p>}
    </section>
  );
}
