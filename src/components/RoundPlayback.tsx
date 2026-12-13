import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeDemoName, type Motion, type Position, type Round, type RoundEconomy, type UtilityKind } from "../replay/review";
import type { Highlight } from "../replay/highlights";
import { nukeFloor, positionsAt } from "../replay/motion";
import { replayKey } from "../replay/replay-key";
import maps from "../replay/maps.json";
import ReplayLiveScoreboard from "./ReplayLiveScoreboard";
import { ReplayEntryEditor } from "./ReplayEntry";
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

type FollowOptions = { followedName?: string; onFollowChange: (name: string | undefined) => void };

function Playback({ map, motion, economy, highlight, startMs, followedName, onFollowChange, reportId, round }: FollowOptions & {
  map: string; motion: Motion; economy?: RoundEconomy; highlight?: Highlight; startMs?: number; reportId?: string; round: number;
}) {
  const end = Math.max(motion.frames.at(-1)?.[0] ?? 0,
    motion.bomb?.result?.ms ?? motion.bomb?.ms ?? 0,
    ...motion.deaths.map(death => Math.ceil(death.seconds * 1000)),
    ...(motion.utility ?? []).map(effect => effect.ms));
  const [ms, setMs] = useState(Math.min(end, highlight?.startMs ?? startMs ?? 0));
  const [playing, setPlaying] = useState(Boolean(highlight));
  const [clipEnd, setClipEnd] = useState(highlight?.endMs);
  const [speed, setSpeed] = useState(1);
  const [showUtility, setShowUtility] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [follow, setFollow] = useState<number | null>(() => {
    const matches = motion.players.flatMap((player, index) => normalizeDemoName(player.name) === followedName ? [index] : []);
    return matches.length === 1 ? matches[0] : null;
  });
  const [floorMode, setFloorMode] = useState<"both" | Floor | "follow">(follow === null ? "both" : "follow");
  const [feed, setFeed] = useState("all");
  const mapPanel = useRef<HTMLDivElement>(null);
  const nuke = map === "de_nuke";
  const stopAt = Math.min(end, clipEnd ?? end);
  const active = playing && ms < stopAt;
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let previous = performance.now();
    function advance(now: number) {
      const change = (now - previous) * speed;
      previous = now;
      setMs(value => Math.min(stopAt, value + change));
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [active, stopAt, speed]);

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
  const alive = new Set(visible.map(player => player.id));
  const trails = new Map<number, Position[]>();
  if (showTrails) {
    for (let ago = 1200; ago > 0; ago -= 240) {
      if (ms < ago) continue;
      for (const player of positionsAt(motion, ms - ago)) {
        if (!alive.has(player.id) || (follow !== null && follow !== player.id)) continue;
        const track = trails.get(player.id) ?? [];
        track.push(player.at);
        trails.set(player.id, track);
      }
    }
  }
  const utility = motion.utility?.filter(effect =>
    effect.ms <= ms && ms < (effect.end ?? effect.ms + utilityStyles[effect.kind].hold)) ?? [];
  const bomb = motion.bomb && motion.bomb.ms <= ms ? motion.bomb : undefined;
  const result = bomb?.result && bomb.result.ms <= ms ? bomb.result.kind : undefined;
  const hasUtility = Boolean(motion.utility?.length || motion.projectiles?.length);
  const followedPosition = visible.find(player => player.id === follow)?.at ??
    casualties.findLast(death => death.victim === follow)?.at;
  const shownFloor = floorMode === "follow" ? (followedPosition ? nukeFloor(followedPosition) : "upper") : floorMode;
  function followPlayer(player: number | null) {
    setFollow(player);
    const name = player === null ? undefined : normalizeDemoName(motion.players[player].name);
    onFollowChange(name && motion.players.filter(row => normalizeDemoName(row.name) === name).length === 1 ? name : undefined);
    if (nuke) setFloorMode(player === null ? "both" : "follow");
  }
  function seek(target: number, at?: Position, bringMap = true) {
    setPlaying(false);
    setClipEnd(undefined);
    setMs(Math.min(end, target));
    const floor = nuke && at ? nukeFloor(at) : null;
    if (floor && floorMode !== "both") setFloorMode(floor);
    if (bringMap && window.matchMedia("(max-width: 670px)").matches) {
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
  const timeline = moments.filter(event => event.kind !== "utility");
  const previousEvent = timeline.findLast(event => event.ms < ms);
  const nextEvent = timeline.find(event => event.ms > ms);
  const aliveCT = visible.filter(({ id }) => motion.players[id].side === "CT").length;
  const aliveT = visible.length - aliveCT;

  function togglePlayback() {
    if (ms >= end) setMs(0);
    if (!active) setClipEnd(undefined);
    setPlaying(!active);
  }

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
          {floorPlayers.map(({ id, at }) => {
            const track = trails.get(id)?.filter(onFloor);
            if (!track?.length) return null;
            return <polyline key={id} data-trail={id}
              className={`round-player-trail round-playback__${motion.players[id].side.toLowerCase()}${id === follow ? " round-player-trail--followed" : ""}`}
              points={[...track, at].map(position => point(position).join(",")).join(" ")} />;
          })}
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
            const age = ms - death.seconds * 1000;
            return <g key={`${death.victim}-${death.seconds}`} transform={`translate(${x} ${y})`}>
              {age < 850 && <circle className="round-elimination-ring" r={18 + age / 21} opacity={1 - age / 850} />}
              <path className="round-playback__death" d="M -13 -13 L 13 13 M 13 -13 L -13 13" />
            </g>;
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
    <div className="round-playback" role="region" aria-label="2D map playback" tabIndex={0} onKeyDown={event => {
      const key = replayKey(event);
      if (key === " ") { event.preventDefault(); togglePlayback(); }
      if (key === "arrowleft" || key === "arrowright") {
        event.preventDefault();
        seek(Math.max(0, ms + (key === "arrowleft" ? -1000 : 1000)), undefined, false);
      }
      if (key === "l" && nuke) {
        event.preventDefault();
        setFloorMode(shownFloor === "both" ? "upper" : shownFloor === "upper" ? "lower" : "both");
      }
    }}>
      {highlight && clipEnd !== undefined && <p className="round-highlight-status" role="status">
        {ms >= stopAt ? "Highlight ended" : active ? "Playing 2D highlight" : "2D highlight paused"} · {highlight.name}
      </p>}
      <div className="round-toolbar">
        {nuke && <div className="view-tabs" role="group" aria-label="Nuke floor">
          {(["both", "upper", "lower"] as const).map(floor => <button type="button" key={floor}
            aria-pressed={floorMode === floor} onClick={() => setFloorMode(floor)}>
            {floor === "both" ? "Both floors" : floor === "upper" ? "Upper" : "Lower"}
          </button>)}
        </div>}
        <label>Follow player <select value={follow ?? ""} onChange={event => {
          followPlayer(event.target.value === "" ? null : Number(event.target.value));
        }}>
          <option value="">Everyone</option>
          {motion.players.map((player, index) => <option key={index} value={index}>{player.name} ({player.side})</option>)}
        </select></label>
        <label><input type="checkbox" checked={showNames} onChange={event => setShowNames(event.target.checked)} /> Player names</label>
        <label><input type="checkbox" checked={showTrails} onChange={event => setShowTrails(event.target.checked)} /> Movement trails</label>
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
          <button type="button" className="transport-play" onClick={togglePlayback}>{active ? "Pause" : ms >= end ? "Replay" : "Play"}</button>
          <button type="button" aria-label="Forward 5 seconds" disabled={ms >= end} onClick={() => setMs(value => Math.min(end, value + 5000))}>+5s</button>
          <button type="button" aria-label="Forward 15 seconds" disabled={ms >= end} onClick={() => setMs(value => Math.min(end, value + 15_000))}>+15s</button>
        </div>
        <span title="Elapsed time since freeze time ended">{time(ms)} / {time(end)}</span>
        <label>Speed <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
          <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
        </select></label>
      </div>
      <div className="round-seek">
        <input type="range" aria-label="Replay time" min="0" max={end} step="any" value={ms}
          aria-valuetext={`${time(ms)} of ${time(end)} elapsed`}
          onChange={event => seek(event.target.valueAsNumber, undefined, false)} />
        {timeline.length > 0 && <div className="round-seek__marks" role="group" aria-label="Kills and bomb events on the timeline">
          {timeline.map((event, index) => <button type="button" key={index} data-kind={event.kind}
            style={{ left: `${end ? event.ms * 100 / end : 0}%` }}
            title={`${time(event.ms)} · ${event.label}`} aria-label={`Jump to ${event.label} at ${time(event.ms)}`}
            onClick={() => seek(event.ms, event.at, false)}>{event.kind === "objective" ? "◆" : "×"}</button>)}
        </div>}
        {timeline.length > 0 && <div className="round-seek__steps">
          <button className="surface-button" type="button" disabled={!previousEvent}
            onClick={() => previousEvent && seek(previousEvent.ms, previousEvent.at, false)}>← Previous event</button>
          <button className="surface-button" type="button" disabled={!nextEvent}
            onClick={() => nextEvent && seek(nextEvent.ms, nextEvent.at, false)}>Next event →</button>
        </div>}
      </div>
      {reportId && <div className="review-actions round-save-actions" role="group" aria-label="Save the current replay moment">
        <ReplayEntryEditor kind="note" point={{ matchId: reportId, map, round, ms: Math.round(ms) }} pause={() => setPlaying(false)} />
        <ReplayEntryEditor kind="play" point={{ matchId: reportId, map, round, ms: Math.round(ms) }} pause={() => setPlaying(false)} />
      </div>}
      <div className="round-playback__layout">
        <div ref={mapPanel} className={`round-maps${nuke && shownFloor === "both" ? " round-maps--split" : ""}`}>
          {(!nuke || shownFloor === "both" || shownFloor === "upper") && renderMap("upper")}
          {nuke && (shownFloor === "both" || shownFloor === "lower") && renderMap("lower")}
          {!calibration && <p>Showing positions on a coordinate grid for this map.</p>}
        </div>
        <div className="round-playback__side">
        <ReplayLiveScoreboard motion={motion} economy={economy} casualties={casualties}
          alive={alive} follow={follow} onFollow={followPlayer} />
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

export default function RoundPlayback({ map, round, reportId, version, highlight, startMs, followedName, onFollowChange }: FollowOptions & {
  map: string; round: Round; reportId?: string; version?: number; highlight?: Highlight; startMs?: number;
}) {
  const [motion, setMotion] = useState<Motion>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
  }, [reportId, round, version, attempt]);
  const data = round.motion ?? motion;
  if (data?.frames.some(frame => frame.length > 1)) {
    return <Playback map={map} motion={data} economy={round.economy} highlight={highlight} startMs={startMs} reportId={reportId} round={round.number}
      followedName={followedName} onFollowChange={onFollowChange} />;
  }
  return error ? <div className="match-review__message">
    <p role="status">Couldn’t load 2D playback.</p>
    <button type="button" className="surface-button" onClick={() => { setError(false); setAttempt(value => value + 1); }}>Retry round</button>
  </div> : <p role="status">{round.hasMotion && !motion ? "Loading 2D playback…" : "2D playback is unavailable for this round."}</p>;
}
