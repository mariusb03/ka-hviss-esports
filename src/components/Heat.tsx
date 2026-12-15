import { useMemo, useState } from "react";
import { ids, members } from "../data/hub";
import { players, type Player } from "../data/players";
import { publishedReview } from "../replay/published";
import { nukeFloor } from "../replay/motion";
import { normalizeDemoName, type Motion, type Position } from "../replay/review";
import maps from "../replay/maps.json";
import { useResource, readJson } from "../data/use-resource";
import { formatMapName } from "../data/match-format";
import type { ArchivedStatMatch as Game } from "../data/match-stat-history";

type Sample = { motion: Motion; winner?: string; game: Game; round: number };
async function sample(game: Game, key: string, signal: AbortSignal) {
  const review = await publishedReview(key)!();
  const result: Sample[] = [];
  let missing = 0;
  for (let i = 0; i < review.rounds.length; i += 4) {
    signal.throwIfAborted();
    const batch = await Promise.all(
      review.rounds.slice(i, i + 4).map(async (r) => {
        try {
          const motion =
            r.motion ??
            (r.hasMotion
              ? await readJson<Motion>(
                  "/replay-data/" + key + "/v" + review.motionVersion + "/" + r.number + ".json",
                  signal,
                )
              : undefined);
          if (motion?.frames.length) return { motion, winner: r.economy?.winner, game, round: r.number };
        } catch {
          signal.throwIfAborted();
        }
      }),
    );
    for (const r of batch)
      if (r) result.push(r);
      else missing++;
  }
  return { result, missing };
}
function project(
  samples: Sample[],
  layer: string,
  who: string,
  map: string,
  lower: boolean,
  round: number,
  side?: "CT" | "T",
) {
  const bounds = maps[map as keyof typeof maps];
  const cells = new Map<string, number>();
  const paths: string[] = [];
  const sites = { A: [0, 0, 0], B: [0, 0, 0] };
  let count = 0,
    rounds = 0;
  const point = (p: Position) => {
    if (map === "de_nuke" && (nukeFloor(p) === "lower") !== lower) return;
    const x = (p[0] - bounds.posX) / bounds.scale,
      y = (bounds.posY - p[1]) / bounds.scale;
    if (x >= 0 && x <= 1024 && y >= 0 && y <= 1024) return [x, y];
  };
  function add(at: Position) {
    const xy = point(at);
    if (!xy) return;
    const key = xy.map((v) => Math.floor(v / 16) * 16 + 8).join(",");
    cells.set(key, (cells.get(key) ?? 0) + 1);
    count++;
  }
  for (const { motion: m, winner, game, round: n } of samples) {
    if (round && round !== n) continue;
    const team = members(game);
    const indices = (id: string) =>
      team
        .filter((p) => !id || p.steam64_id === id)
        .flatMap((p) => {
          const hits = m.players.flatMap((q, i) =>
            normalizeDemoName(q.name) === normalizeDemoName(p.name) ? [i] : [],
          );
          return hits.length === 1 ? hits : [];
        });
    const all = indices(""),
      focus = indices(who).filter((i) => !side || m.players[i].side === side);
    const site = m.bomb?.site;
    if (site && sites[site]) {
      const tally = sites[site];
      tally[0]++;
      const sides = new Set(all.map((i) => m.players[i].side));
      if (winner && sides.size === 1) {
        tally[1]++;
        if (sides.has(winner as "CT" | "T")) tally[2]++;
      }
    }
    if (layer === "Utility") {
      rounds++;
      for (const u of m.utility ?? []) add(u.at);
      continue;
    }
    if (!focus.length) continue;
    rounds++;
    if (layer === "Kills" || layer === "Deaths") {
      for (const d of m.deaths) {
        if (!d.at) continue;
        if (
          layer === "Deaths"
            ? focus.includes(d.victim)
            : d.attacker != null &&
              focus.includes(d.attacker) &&
              m.players[d.attacker]?.side !== m.players[d.victim]?.side
        )
          add(d.at);
      }
    } else
      for (const i of focus) {
        let path = "",
          drawing = false,
          last = -1000;
        for (const [ms, ...positions] of m.frames) {
          if (ms - last < 500) continue;
          last = ms;
          const pos = positions.find((a) => a[0] === i);
          if (!pos) {
            drawing = false;
            continue;
          }
          const at: Position = [pos[1], pos[2], pos[3]];
          const xy = point(at);
          if (!xy) {
            drawing = false;
            continue;
          }
          if (layer === "Positions") add(at);
          else {
            path += (drawing ? "L" : "M") + xy.map(Math.round).join(" ");
            drawing = true;
            count++;
          }
        }
        if (path) paths.push(path);
      }
  }
  return { cells, paths, count, sites, rounds };
}
export default function Heat({ games, player }: { games: Game[]; player: Player }) {
  const available = useMemo(
    () =>
      games.flatMap((game) => {
        const key = ids(game).find((id) => publishedReview(id));
        return key && game.map && Object.hasOwn(maps, game.map) ? [{ game, key }] : [];
      }),
    [games],
  );
  const requested = new URLSearchParams(location.hash.split("?")[1]).get("map");
  const [map, setMap] = useState(
    available.find((v) => v.game.map === requested)?.game.map ?? available[0]?.game.map ?? "",
  );
  const [game, setGame] = useState("");
  const [layer, change] = useState(requested ? "Deaths" : "Kills");
  const [round, setRound] = useState(0);
  const [lower, floor] = useState(false);
  const [compare, toggle] = useState(false);
  const [who, focus] = useState("");
  const options = available.filter((v) => v.game.map === map);
  const loader = useMemo(() => {
    const choices = available
      .filter((v) => v.game.map === map && (!game || game === "recent" || v.key === game))
      .slice(0, game === "recent" ? 3 : 1);
    if (!choices.length) return;
    return async (signal: AbortSignal) => {
      const result: Sample[] = [];
      let missing = 0;
      for (const v of choices) {
        const part = await sample(v.game, v.key, signal);
        result.push(...part.result);
        missing += part.missing;
      }
      return { result, missing };
    };
  }, [available, map, game]);
  const { data, error, retry } = useResource(loader);
  const plot = useMemo(
    () => data && project(data.result, layer, who, map, lower, round),
    [data, layer, who, map, lower, round],
  );
  const split = compare && layer !== "Utility" && layer !== "Routes";
  const pair = useMemo(
    () =>
      split && data
        ? (["CT", "T"] as const).map((side) => ({
            side,
            ...project(data.result, layer, who, map, lower, round, side),
          }))
        : [],
    [split, data, layer, who, map, lower, round],
  );
  if (!available.length) return <p>No mapped demos available.</p>;
  const peak = Math.max(1, ...(split ? pair.flatMap((p) => [...p.cells.values()]) : (plot?.cells.values() ?? [])));
  return (
    <>
      <details className="display-tools">
        <summary>
          {requested && !available.some((v) => v.game.map === requested) ? "Requested demo unavailable · " : ""}
          {formatMapName(map)} · {who ? players.find((p) => p.steamId === who)?.name : "Nupix"} · Change map or
          demo
        </summary>
        <div className="hub-line">
          <label>
            Map{" "}
            <select
              value={map}
              onChange={(e) => {
                setMap(e.target.value);
                setGame("");
                floor(false);
                setRound(0);
              }}
            >
              {[...new Set(available.map((v) => v.game.map))].map((m) => (
                <option key={m} value={m}>
                  {formatMapName(m)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Demo{" "}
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
          <label>
            Focus{" "}
            <select disabled={layer === "Utility"} value={who} onChange={(e) => focus(e.target.value)}>
              <option value="">Nupix</option>
              {players.map((p) => (
                <option key={p.steamId} value={p.steamId}>
                  {p.name}
                  {player === p ? " ★" : ""}
                </option>
              ))}
            </select>
          </label>
          {map === "de_nuke" && <button onClick={() => floor(!lower)}>{lower ? "Lower B ↕" : "Upper A ↕"}</button>}
        </div>
      </details>
      <nav>
        {["Kills", "Deaths", "Positions", "Routes", "Utility"].map((l) => (
          <button key={l} aria-pressed={layer === l} onClick={() => change(l)}>
            {l}
          </button>
        ))}
      </nav>
      {!["Routes", "Utility"].includes(layer) && (
        <button aria-pressed={compare} onClick={() => toggle(!compare)}>
          Compare CT / T
        </button>
      )}
      {error ? (
        <button onClick={retry}>Retry demo</button>
      ) : !plot || !data ? (
        <p>Reading round positions…</p>
      ) : (
        <div className="hub-heat">
          <div className={split ? "heat-pair" : "heat-single"}>
            {(split ? pair : [{ ...plot, side: "Combined" }]).map((plot) => (
              <div key={plot.side}>
                <b>
                  {plot.side} · {plot.count} samples · {plot.rounds} rounds
                </b>
                {layer !== "Routes" && (
                  <div className="intensity">
                    1 sample <i /> {peak} peak
                  </div>
                )}
                <svg viewBox="0 0 1024 1024" role="img" aria-label={layer + " · " + plot.count + " samples"}>
                  <image
                    width="1024"
                    height="1024"
                    opacity=".72"
                    href={"/replay-maps/" + (lower ? "nuke-lower" : map.slice(3)) + ".png"}
                  />
                  <defs>
                    <radialGradient id={"density" + plot.side}>
                      <stop stopColor="#fff9b8" />
                      <stop offset=".35" stopColor="#ff8945" />
                      <stop offset="1" stopColor="#ff411a" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  {Array.from(plot.cells, ([key, value]) => {
                    const [x, y] = key.split(",");
                    return (
                      <circle
                        key={key}
                        cx={x}
                        cy={y}
                        r={22}
                        fill={"url(#density" + plot.side + ")"}
                        opacity={0.24 + 0.76 * Math.sqrt(value / peak)}
                      />
                    );
                  })}
                  {plot.paths.map((path, i) => (
                    <path
                      key={i}
                      d={path}
                      fill="none"
                      stroke="#80ffff"
                      strokeWidth={3}
                      opacity={plot.paths.length > 10 ? 0.18 : 0.85}
                    />
                  ))}
                </svg>
              </div>
            ))}
          </div>
          <details className="hub-card display-tools" open>
            <summary>Round & plant breakdown</summary>
            <label>
              Round{" "}
              <select value={round} onChange={(e) => setRound(+e.target.value)}>
                <option value={0}>All rounds</option>
                {[...new Set(data.result.map((s) => s.round))]
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <option key={n}>{n}</option>
                  ))}
              </select>
            </label>

            <strong>{plot.count.toLocaleString()} samples</strong>
            <p>
              {plot.rounds} rounds ·{" "}
              {layer === "Utility"
                ? "Both teams · detonation locations"
                : layer === "Kills"
                  ? "Enemy death locations"
                  : layer === "Deaths"
                    ? "Death locations"
                    : "Every half second"}
            </p>
            {!plot.count && <p>No matching events. Try another player or floor.</p>}
            {data.missing > 0 && <button onClick={retry}>Retry {data.missing} missing rounds</button>}
            <h3>Plants · both floors</h3>
            {Object.entries(plot.sites).map(([s, [total, known, wins]]) => (
              <p key={s}>
                {s} · {total} plants · Nupix won {wins}/{known} known
              </p>
            ))}
            <p>Site results cover the team. Brighter areas show more samples within this selection.</p>
          </details>
        </div>
      )}
    </>
  );
}
