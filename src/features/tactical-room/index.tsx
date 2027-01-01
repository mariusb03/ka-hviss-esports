import { Drills } from "./Drills";
import { useMemo, useState } from "react";
import { players, type Player } from "../../data/players";
import { portrait, mapPhoto } from "../../data/stage";
import { mapLabel } from "../../data/match-format";
import { pct, members } from "../../data/hub";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history";
import { layers, report, type Layer, type Side } from "./evidence";
import { useAvailable, useDemos } from "./useDemos";
import Radar from "./Radar";
import "./room.css";
const name = (id: string) => players.find((p) => p.steamId === id)!.name;
export default function TacticalRoom({ games, player }: { games: Game[]; player: Player }) {
  const archive = useAvailable(games);
  const query = new URLSearchParams(location.hash.split("?")[1]);
  const requested = query.get("map");
  const [team] = useState(() =>
    [...new Set(query.get("five")?.split(","))].filter((id) => players.some((p) => p.steamId === id)).slice(0, 5),
  );
  const available = useMemo(
    () =>
      team.length ? archive.filter((v) => members(v.game).some((p) => team.includes(p.steam64_id))) : archive,
    [archive, team],
  );
  const [map, setMap] = useState(requested || available[0]?.game.map || "");
  const [game, setGame] = useState("");
  const [who, focus] = useState("");
  const [round, setRound] = useState(0);
  const [siteFilter, filterSite] = useState("");
  const [lower, floor] = useState(false);
  const [mode, choose] = useState<Side | "Both" | "Compare">("Both");
  const [layer, change] = useState<Layer>(query.get("layer") === "positions" ? "Positions" : "Openings");
  const { options, data, error, retry } = useDemos(available, map, game);
  const samples = useMemo(() => data?.result.filter((s) => !round || s.round === round) ?? [], [data, round]);
  const plan = useMemo(() => report(samples, team), [samples, team]);
  const roster = team.length ? team.map((id) => players.find((p) => p.steamId === id)!) : players;
  const utility = layer === "Utility",
    personal = !utility && layer !== "Plants";
  const sides = ["CT", "T"] as const;
  const [ct, t] = sides.map((s) => plan.sides[s]);
  const gap = ct.wins / ct.n - t.wins / t.n;
  if (!available.length) return <p>No mapped demos available.</p>;
  return (
    <section className="tactical" aria-label="Tactical Map Room">
      <header style={{ backgroundImage: `linear-gradient(90deg,#04131ff7,#04131f96),url("${mapPhoto(map)}")` }}>
        <div>
          <small>
            {team.length === 1 ? roster[0].name : team.length ? "Veto lineup" : "Nupix"} · Replay analysis
          </small>
          <h2>{mapLabel(map)}</h2>
        </div>
        <label>
          Map
          <select
            value={map}
            onChange={(e) => {
              setMap(e.target.value);
              filterSite("");
              setGame("");
              floor(false);
              setRound(0);
            }}
          >
            {!options.length && <option value={map}>Unavailable</option>}
            {[...new Set(available.map((v) => v.game.map!))].map((m) => (
              <option key={m} value={m}>
                {mapLabel(m)}
              </option>
            ))}
          </select>
        </label>
        {!!options.length && (
          <label>
            Demo
            <select
              value={game || options[0]?.key}
              onChange={(e) => {
                setGame(e.target.value);
                setRound(0);
              }}
            >
              {options.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.game.finishedAt.slice(0, 10)} · {v.game.teamScore?.join("–")}
                </option>
              ))}
              {options.length > 1 && <option value="recent">Latest {Math.min(3, options.length)} demos</option>}
            </select>
          </label>
        )}
      </header>
      {!options.length ? (
        <p>No matching demo for this map yet. Choose another map above.</p>
      ) : (
        <>
          <div className="tac-layers">
            {layers.map((l) => (
              <button
                key={l}
                aria-pressed={layer === l}
                onClick={() => {
                  change(l);
                  filterSite("");
                }}
              >
                {l}
              </button>
            ))}
          </div>
          {personal && (
            <>
              <select
                className="tac-mobile"
                aria-label="Player focus"
                value={who}
                onChange={(e) => focus(e.target.value)}
              >
                <option value="">{team.length ? "Veto lineup" : "All Nupix players"}</option>
                {roster.map((p) => (
                  <option key={p.steamId} value={p.steamId}>
                    {p.name}
                    {p === player ? " ★" : ""}
                  </option>
                ))}
              </select>
              <div className="tac-players">
                <button aria-pressed={!who} onClick={() => focus("")}>
                  All
                </button>
                {roster.map((p) => (
                  <button key={p.steamId} aria-pressed={who === p.steamId} onClick={() => focus(p.steamId)}>
                    <img {...portrait(p)} alt="" />
                    {p.name}
                    {p === player ? " ★" : ""}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="tac-tools">
            {!utility &&
              (["Both", "CT", "T", "Compare"] as const).map((s) => (
                <button key={s} aria-pressed={mode === s} onClick={() => choose(s)}>
                  {s}
                </button>
              ))}
            {map === "de_nuke" && (
              <button onClick={() => floor(!lower)}>{lower ? "Lower B ↕" : "Upper A ↕"}</button>
            )}
            <select aria-label="Round" value={round} onChange={(e) => setRound(+e.target.value)}>
              <option value={0}>All rounds</option>
              {[...new Set(data?.result.map((s) => s.round))]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    Round {n}
                  </option>
                ))}
            </select>
          </div>
          <p>
            {layer === "Plants" && siteFilter && (
              <button onClick={() => filterSite("")}>Site {siteFilter} ×</button>
            )}{" "}
            {utility
              ? "Both teams · detonation locations. Throwers unavailable."
              : layer === "Plants"
                ? "Plant locations in squad rounds."
                : layer === "Positions"
                  ? "Brighter areas show more time spent."
                  : layer === "Routes"
                    ? "Recorded paths while alive."
                    : "Teal · kills / coral · deaths at victim positions."}{" "}
            {!["Positions", "Routes"].includes(layer) && "Select a point to review the moment."}
          </p>
          {error ? (
            <button onClick={retry}>Retry demo</button>
          ) : !data ? (
            <p role="status">Reading round positions…</p>
          ) : (
            <>
              {data.missing > 0 && (
                <button onClick={retry}>Partial data · retry {data.missing} missing rounds</button>
              )}
              <Drills rows={plan.rows} />
              <div className="tac-layout" data-split={!utility && mode === "Compare"}>
                <Radar
                  key={[siteFilter, map, game, layer, who, mode, lower, round].join("/")}
                  samples={
                    layer === "Plants" && siteFilter
                      ? samples.filter((s) => s.motion.bomb?.site === siteFilter)
                      : samples
                  }
                  pins={plan.plants}
                  team={team}
                  layer={layer}
                  who={personal ? who : ""}
                  map={map}
                  lower={lower}
                  side={!utility && (mode === "CT" || mode === "T") ? mode : undefined}
                  compare={!utility && mode === "Compare"}
                />
                <aside>
                  <section>
                    <small>Squad brief · {plan.rows.length} rounds</small>
                    <div className="tac-stats">
                      {sides.map((s) => {
                        const v = plan.sides[s];
                        return (
                          <div key={s}>
                            {s} wins<b>{pct(v.wins, v.n)}</b>
                            {v.wins} / {v.n}
                          </div>
                        );
                      })}
                    </div>
                    <p>
                      {Math.min(ct.n, t.n) < 5
                        ? "Need five decided rounds per side to compare."
                        : Math.abs(gap) < 0.05
                          ? "Even sides. Review the opening trades."
                          : gap < 0
                            ? "CT trails. Review opening deaths before assigning anchors."
                            : "T trails. Check entry routes and the first trade."}
                    </p>
                  </section>
                  <section>
                    <small>After plant · squad wins</small>
                    {(["A", "B"] as const).map((site) => (
                      <div className="tac-site" key={site}>
                        <button
                          onClick={() => {
                            change("Plants");
                            document.querySelector(".tac-layout")?.scrollIntoView({ block: "start" });
                            filterSite(site);
                            choose("Both");
                            floor(map === "de_nuke" && site === "B");
                          }}
                        >
                          {site}
                        </button>
                        {sides.map((s) => {
                          const v = plan.sites[site][s];
                          return (
                            <div key={s}>
                              {s} · {pct(v.wins, v.n)}
                              <br />
                              {v.wins} / {v.n}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </section>
                  <section>
                    <small>Suggested CT anchors</small>
                    {!plan.assignments.length && <b>Not enough position data</b>}
                    {plan.assignments.map((a) => (
                      <button
                        key={a.site}
                        onClick={() => {
                          change("Positions");
                          document.querySelector(".tac-layout")?.scrollIntoView({ block: "start" });
                          focus(a.id);
                          choose("CT");
                          floor(map === "de_nuke" && a.site === "B");
                        }}
                      >
                        {a.site} · {name(a.id)} · {a.n} rounds ↗
                      </button>
                    ))}
                    <p>
                      Based on positions 12 seconds in, within 850 units of recorded plants in at least three CT
                      rounds.
                    </p>
                  </section>
                  <p>
                    Brief covers both floors and all{" "}
                    {team.length ? "selected players who appeared, including partial lineups" : "Nupix players"} in
                    the chosen rounds. Radar filters apply only to the map.
                  </p>
                </aside>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
