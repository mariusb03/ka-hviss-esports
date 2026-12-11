import { useEffect, useMemo, useRef, useState } from "react";
import type { Motion, Position, Round, UtilityKind } from "../replay/review";
import { nukeFloor, positionsAt } from "../replay/motion";
import maps from "../replay/maps.json";
import "./RoundPlayback.css";

const utilityStyles: Record<UtilityKind, { label: string; mark: string; radius: number; hold: number }> = {
  he: { label: "HE grenade", mark: "HE", radius: 30, hold: 950 },
  flash: { label: "Flash", mark: "✦", radius: 33, hold: 800 },
  smoke: { label: "Smoke", mark: "S", radius: 29, hold: 20_000 },
  fire: { label: "Fire", mark: "F", radius: 33, hold: 7_000 },
  decoy: { label: "Decoy", mark: "D", radius: 24, hold: 15_000 },
};

function time(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

type Floor = "upper" | "lower";

function Playback({ map, motion }: { map: string; motion: Motion }) {
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showUtility, setShowUtility] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [floorMode, setFloorMode] = useState<"both" | Floor | "follow">("both");
  const [follow, setFollow] = useState<number | null>(null);
  const [feed, setFeed] = useState("all");
  const mapPanel = useRef<HTMLDivElement>(null);
  const nuke = map === "de_nuke";
  const end = Math.max(motion.frames.at(-1)?.[0] ?? 0,
    motion.bomb?.result?.ms ?? motion.bomb?.ms ?? 0,
    ...motion.deaths.map(death => Math.ceil(death.seconds * 1000)),
    ...(motion.utility ?? []).map(effect => effect.ms));
  const active = playing && ms < end;
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let previous = performance.now();
    function advance(now: number) {
      const change = (now - previous) * speed;
      previous = now;
      setMs(value => Math.min(end, value + change));
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [active, end, speed]);

  const calibration = maps[map as keyof typeof maps];
  const bounds = useMemo(() => {
    if (calibration) return calibration;
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const [, ...positions] of motion.frames) for (const [, x, y] of positions) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
    if (!Number.isFinite(left)) return { posX: -1, posY: 1, scale: 1 };
    const size = Math.max(right - left, top - bottom, 1) * 1.14;
    return { posX: (left + right - size) / 2, posY: (bottom + top + size) / 2, scale: size / 1024 };
  }, [calibration, motion]);
  const point = ([x, y]: Position) => [(x - bounds.posX) / bounds.scale, (bounds.posY - y) / bounds.scale];
  const lowerView = useMemo(() => {
    if (!nuke) return "";
    let left = 330, top = 240, right = 900, bottom = 830;
    function fit([x, y, z]: Position) {
      if (nukeFloor([x, y, z]) !== "lower") return;
      const u = (x - bounds.posX) / bounds.scale;
      const v = (bounds.posY - y) / bounds.scale;
      left = Math.min(left, u - 42);
      top = Math.min(top, v - 42);
      right = Math.max(right, u + 42);
      bottom = Math.max(bottom, v + 42);
    }
    for (const [, ...positions] of motion.frames) for (const [, x, y, z] of positions) fit([x, y, z]);
    for (const effect of motion.utility ?? []) fit(effect.at);
    for (const flight of motion.projectiles ?? []) for (const [, x, y, z] of flight.points) fit([x, y, z]);
    if (motion.bomb) fit(motion.bomb.at);
    return `${left} ${top} ${right - left} ${bottom - top}`;
  }, [bounds, motion, nuke]);
  const casualties = motion.deaths.filter(death => death.seconds * 1000 <= ms);
  const visible = positionsAt(motion, ms);
  const utility = motion.utility?.filter(effect =>
    effect.ms <= ms && ms < (effect.end ?? effect.ms + utilityStyles[effect.kind].hold)) ?? [];
  const bomb = motion.bomb && motion.bomb.ms <= ms ? motion.bomb : undefined;
  const result = bomb?.result && bomb.result.ms <= ms ? bomb.result.kind : undefined;
  const hasUtility = Boolean(motion.utility?.length || motion.projectiles?.length);
  const followedPosition = visible.find(player => player.id === follow)?.at ??
    casualties.findLast(death => death.victim === follow)?.at;
  const shownFloor = floorMode === "follow" ? (followedPosition ? nukeFloor(followedPosition) : "upper") : floorMode;
  function seek(target: number, at?: Position) {
    setPlaying(false);
    setMs(Math.min(end, target));
    const floor = nuke && at ? nukeFloor(at) : null;
    if (floor && floorMode !== "both") setFloorMode(floor);
    if (window.matchMedia("(max-width: 670px)").matches) {
      requestAnimationFrame(() => {
        const map = mapPanel.current;
        const target = floor ? map?.querySelector(`[data-floor="${floor}"]`)?.closest("figure") : map;
        (target ?? map)?.scrollIntoView({ block: "start" });
      });
    }
  }
  const moments = useMemo(() => {
    const kills = motion.deaths.map(death => {
      const victim = motion.players[death.victim];
      const attacker = death.attacker === undefined ? undefined : motion.players[death.attacker];
      const label = attacker && death.attacker !== death.victim
        ? `${attacker.name} → ${victim.name}` : `${victim.name} died`;
      return { ms: Math.ceil(death.seconds * 1000), label, at: death.at, kind: "kills", detail: death.weapon || "World" };
    });
    const utility = (motion.utility ?? []).map(effect => ({
      ms: effect.ms, label: utilityStyles[effect.kind].label, at: effect.at, kind: "utility", detail: "Utility",
    }));
    const bomb = motion.bomb;
    const objective = bomb ? [{
      ms: bomb.ms, label: `Bomb planted${bomb.site ? " at " + bomb.site : ""}`,
      at: bomb.at, kind: "objective", detail: "Objective",
    }, ...(bomb.result ? [{
      ms: bomb.result.ms, label: `Bomb ${bomb.result.kind}`, at: bomb.at, kind: "objective", detail: "Objective",
    }] : [])] : [];
    return [...kills, ...utility, ...objective].sort((a, b) => a.ms - b.ms);
  }, [motion]);
  const events = moments.filter(event => feed === "all" || feed === event.kind);
  const aliveCT = visible.filter(({ id }) => motion.players[id].side === "CT").length;
  const aliveT = visible.length - aliveCT;

  function renderMap(floor: Floor) {
    const onFloor = (at: Position) => !nuke || nukeFloor(at) === floor;
    const asset = nuke && floor === "lower" ? "nuke-lower" : map.slice(3);
    const floorPlayers = visible.filter(({ at }) => onFloor(at));
    return <figure className="round-map" key={floor}>
      {nuke && <figcaption>
        {floor === "upper" ? "Upper · A site" : "Lower · B site"}
        <span>{floorPlayers.length} alive</span>
      </figcaption>}
      <svg viewBox={nuke && shownFloor === "lower" && floor === "lower" ? lowerView : "0 0 1024 1024"}
          className="round-playback__map" role="img"
          aria-label={`${map.replace(/^de_/, "")} ${nuke ? floor + " floor" : "map"}`} data-floor={floor}>
          {calibration && <image href={`/replay-maps/${asset}.png`} width="1024" height="1024" />}
          {showUtility && motion.projectiles?.map(({ kind, points }, index) => {
            const first = points[0];
            const last = points.at(-1);
            if (!first || !last || ms < first[0] || ms >= last[0] + 125) return null;
            const next = points.findIndex(([t]) => t > ms);
            const before = next > 0 ? points[next - 1] : last;
            const after = next > 0 ? points[next] : before;
            const ratio = after[0] === before[0] ? 0 : (ms - before[0]) / (after[0] - before[0]);
            const at: Position = [
              before[1] + (after[1] - before[1]) * ratio,
              before[2] + (after[2] - before[2]) * ratio,
              before[3] + (after[3] - before[3]) * ratio,
            ];
            if (!onFloor(at)) return null;
            const trail = points.filter(([t, x, y, z]) => t <= ms && t >= ms - 650 && onFloor([x, y, z]))
              .map(([, x, y, z]) => point([x, y, z]).join(","));
            const [x, y] = point(at);
            return <g key={index} className={`round-utility round-utility--${kind}`} data-flight={kind}>
              <title>{utilityStyles[kind].label} in flight</title>
              <polyline points={[...trail, `${x},${y}`].join(" ")} />
              <circle cx={x} cy={y} r="9" />
            </g>;
          })}
          {showUtility && utility.filter(effect => onFloor(effect.at)).map(effect => {
            const [x, y] = point(effect.at);
            const { label, mark, radius } = utilityStyles[effect.kind];
            return <g key={`${effect.kind}-${effect.ms}-${x}-${y}`} data-effect={effect.kind}
              className={`round-utility round-utility--${effect.kind}`} transform={`translate(${x} ${y})`}>
              <title>{label}</title>
              <circle r={effect.kind === "smoke" ? Math.max(radius, 140 / bounds.scale) : radius} />
              <text dy=".35em">{mark}</text>
            </g>;
          })}
          {floorPlayers.map(({ id, at }) => {
            const [x, y] = point(at);
            const player = motion.players[id];
            return <g key={id} data-player={id} className={`round-marker round-marker--${player.side.toLowerCase()}${follow === id ? " round-marker--followed" : ""}`}
              transform={`translate(${x} ${y})`}>
              <title>{player.name} · {player.side}</title>
              <circle r={follow === id ? 20 : 15} />
              {(showNames || follow === id) && <text y="-24">{player.name}</text>}
            </g>;
          })}
          {casualties.filter(death => death.at && onFloor(death.at) && ms - death.seconds * 1000 < 3200).map(death => {
            const [x, y] = point(death.at!);
            return <path key={`${death.victim}-${death.seconds}`} className="round-playback__death"
              transform={`translate(${x} ${y})`} d="M -13 -13 L 13 13 M 13 -13 L -13 13" />;
          })}
          {bomb && onFloor(bomb.at) && (() => {
            const [x, y] = point(bomb.at);
            return <g className={`round-bomb${result ? " round-bomb--resolved" : ""}`} data-bomb={result ?? "planted"}
              transform={`translate(${x} ${y})`}>
              <title>{result ? `Bomb ${result}` : "Bomb planted"}</title>
              <rect x="-24" y="-20" width="48" height="40" rx="8" />
              <text dy=".35em">{bomb.site ?? "C4"}</text>
            </g>;
          })()}
      </svg>
    </figure>;
  }

  return (
    <div className="round-playback">
      <div className="round-toolbar">
        {nuke && <div className="view-tabs" role="group" aria-label="Nuke floor">
          {(["both", "upper", "lower"] as const).map(floor => <button type="button" key={floor}
            aria-pressed={floorMode === floor} onClick={() => setFloorMode(floor)}>
            {floor === "both" ? "Both floors" : floor === "upper" ? "Upper" : "Lower"}
          </button>)}
        </div>}
        <label>Follow player <select value={follow ?? ""} onChange={event => {
          const next = event.target.value === "" ? null : Number(event.target.value);
          setFollow(next);
          if (nuke) setFloorMode(next === null ? "both" : "follow");
        }}>
          <option value="">Everyone</option>
          {motion.players.map((player, index) => <option key={index} value={index}>{player.name} ({player.side})</option>)}
        </select></label>
        <label><input type="checkbox" checked={showNames} onChange={event => setShowNames(event.target.checked)} /> Player names</label>
        {nuke && floorMode === "follow" && <span className="nupix-muted">Following on the {shownFloor} floor</span>}
      </div>
      <div className="round-status" aria-label="Round status">
        <span className="round-playback__ct"><b>{aliveCT}</b> CT alive</span>
        <span className="round-playback__t"><b>{aliveT}</b> T alive</span>
        <span>{bomb ? result ? `Bomb ${result}` : `Bomb planted${bomb.site ? " at " + bomb.site : ""}` : "Bomb unplanted"}</span>
      </div>
      <div className="round-playback__controls">
        <div className="replay-transport" role="group" aria-label="Playback controls">
          <button type="button" aria-label="Back 15 seconds" disabled={ms <= 0} onClick={() => setMs(value => Math.max(0, value - 15_000))}>−15s</button>
          <button type="button" aria-label="Back 5 seconds" disabled={ms <= 0} onClick={() => setMs(value => Math.max(0, value - 5000))}>−5s</button>
          <button type="button" className="transport-play" onClick={() => {
            if (ms >= end) setMs(0);
            setPlaying(!active);
          }}>{active ? "Pause" : ms >= end ? "Replay" : "Play"}</button>
          <button type="button" aria-label="Forward 5 seconds" disabled={ms >= end} onClick={() => setMs(value => Math.min(end, value + 5000))}>+5s</button>
          <button type="button" aria-label="Forward 15 seconds" disabled={ms >= end} onClick={() => setMs(value => Math.min(end, value + 15_000))}>+15s</button>
        </div>
        <span>{time(ms)} / {time(end)}</span>
        <input type="range" aria-label="Replay time" min="0" max={end} step="any" value={ms}
          aria-valuetext={`${time(ms)} of ${time(end)}`}
          onChange={event => { setPlaying(false); setMs(event.target.valueAsNumber); }} />
        <label>Speed <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
          <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
        </select></label>
      </div>
      <div className="round-playback__layout">
        <div ref={mapPanel} className={`round-maps${nuke && shownFloor === "both" ? " round-maps--split" : ""}`}>
          {(!nuke || shownFloor === "both" || shownFloor === "upper") && renderMap("upper")}
          {nuke && (shownFloor === "both" || shownFloor === "lower") && renderMap("lower")}
          {!calibration && <p>Showing positions on a coordinate grid for this map.</p>}
        </div>
        <aside className="round-playback__kills" aria-label="Round events">
          <div className="round-event-heading">
            <h4>Round events</h4>
            <label className="sr-only" htmlFor="round-event-filter">Filter round events</label>
            <select id="round-event-filter" value={feed} onChange={event => setFeed(event.target.value)}>
              <option value="all">All events</option><option value="kills">Kills</option>
              <option value="utility">Utility</option><option value="objective">Objective</option>
            </select>
          </div>
          {motion.bomb && <button type="button" className="round-bomb-jump"
            onClick={() => seek(motion.bomb!.ms, motion.bomb!.at)}>Jump to bomb plant · {time(motion.bomb.ms)}</button>}
          {events.length ? <ol>{events.map((event, index) => (
            <li key={index}>
              <button type="button" data-reached={event.ms <= ms} onClick={() => seek(event.ms, event.at)}>
                <span>{time(event.ms)} · {event.detail}{nuke && event.at ? ` · ${nukeFloor(event.at)}` : ""}</span>
                <strong>{event.label}</strong>
              </button>
            </li>
          ))}</ol> : <p>No events of this type in this round.</p>}
        </aside>
      </div>
      {hasUtility && <div className="round-utility__legend">
        <label><input type="checkbox" checked={showUtility} onChange={event => setShowUtility(event.target.checked)} /> Utility</label>
        {Object.entries(utilityStyles).map(([kind, { label, mark }]) => (
          <span key={kind} className={`round-utility--${kind}`}><b>{mark}</b> {label}</span>
        ))}
      </div>}
      {calibration && <small>Minimaps by <a href="https://setpos.gg">setpos.gg</a>{nuke && <> · <a href="https://github.com/MurkyYT/cs2-map-icons">Lower radar by Valve</a></>}</small>}
    </div>
  );
}

export default function RoundPlayback({ map, round, reportId, version }: {
  map: string; round: Round; reportId?: string; version?: number;
}) {
  const [motion, setMotion] = useState<Motion>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!reportId || !round.hasMotion) return;
    const controller = new AbortController();
    fetch(`/replay-data/${reportId}/v${version}/${round.number}.json`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Round movement unavailable");
        return response.json() as Promise<Motion>;
      })
      .then(setMotion).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [reportId, round, version]);
  const data = round.motion ?? motion;
  if (data?.frames.some(frame => frame.length > 1)) return <Playback map={map} motion={data} />;
  return <p role="status">{error ? "Couldn’t load 2D playback. Refresh the page to retry."
    : round.hasMotion && !motion ? "Loading 2D playback…" : "2D playback is unavailable for this round."}</p>;
}
