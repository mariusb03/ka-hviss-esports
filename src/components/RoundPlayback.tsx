import { players } from "../data/players";
import { RoundLab } from "./Academy";
import { Parallel } from "../features/replay/Parallel";
import { estimate } from "../data/career";
import { roundClock as time } from "../replay/clock";
import { useResource } from "../data/use-resource";
import ReplayMap from "../features/replay/ReplayMap";
import { utilityStyles, roundEvents, roundDuration, frameAt, type Floor } from "../replay/playback";
import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeDemoName, type Motion, type Position, type Round, type RoundEconomy } from "../replay/review";
import type { Highlight } from "../replay/highlights";
import { nukeFloor } from "../replay/motion";
import { replayKey } from "../replay/replay-key";
import maps from "../replay/maps.json";
import ReplayLiveScoreboard from "./ReplayLiveScoreboard";
import { ReplayEntryEditor } from "./ReplayEntry";
import "./RoundPlayback.css";

type FollowOptions = {
  tools: {
    chain: boolean;
    setChain: (v: boolean) => void;
    director: boolean;
    direct: (v: boolean) => void;
    autoStart: boolean;
    advance?: () => void;
    rounds: Round[];
    version?: number;
  };
  followedName?: string;
  onFollowChange: (name: string | undefined) => void;
};

function Playback({
  map,
  motion,
  economy,
  highlight,
  startMs,
  tools,
  followedName,
  onFollowChange,
  reportId,
  round,
}: FollowOptions & {
  map: string;
  motion: Motion;
  economy?: RoundEconomy;
  highlight?: Highlight;
  startMs?: number;
  reportId?: string;
  round: number;
}) {
  const end = useMemo(() => roundDuration(motion), [motion]);
  useEffect(() => {
    if (reportId)
      try {
        localStorage.setItem("nupix:last-round", reportId + "/rounds/" + round);
      } catch {
        /* optional */
      }
  }, [reportId, round]);
  const [ms, setMs] = useState(Math.min(end, highlight?.startMs ?? startMs ?? 0));
  const [playing, setPlaying] = useState(Boolean(highlight || tools.autoStart));
  const [countdown, setCountdown] = useState(0);
  useEffect(() => {
    if (countdown === 0) return;
    const t = setTimeout(() => {
      setCountdown(countdown - 1);
      if (countdown === 1) setPlaying(true);
    }, 700);
    return () => clearTimeout(t);
  }, [countdown]);

  const [clipEnd, setClipEnd] = useState(highlight?.endMs);
  const [solo, isolate] = useState(false);
  const [speed, setSpeed] = useState(() => {
    try {
      const n = Number(sessionStorage.getItem("nu:speed"));
      if ([0.5, 1, 2].includes(n)) return n;
    } catch {
      /*optional*/
    }
    return 1;
  });
  const [vision, cones] = useState(false);
  const [showUtility, setShowUtility] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [showTrails, setShowTrails] = useState(true);
  const [manual, setFollow] = useState<number | null>(() => {
    const matches = motion.players.flatMap((player, index) =>
      normalizeDemoName(player.name) === followedName ? [index] : [],
    );
    return matches.length === 1 ? matches[0] : null;
  });
  const [floorMode, setFloorMode] = useState<"both" | Floor | "follow">(() => {
    if (manual !== null) return "follow";
    try {
      const f = sessionStorage.getItem("nu:floor");
      if (f === "lower" || f === "upper") return f;
    } catch {
      /*session*/
    }
    return "both";
  });
  useEffect(() => {
    try {
      sessionStorage.setItem("nu:speed", String(speed));
      if (map === "de_nuke" && floorMode !== "follow") sessionStorage.setItem("nu:floor", floorMode);
    } catch {
      /*session*/
    }
  }, [map, speed, floorMode]);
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
      setMs((value) => Math.min(stopAt, value + change));
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [active, stopAt, speed]);

  const calibration = maps[map as keyof typeof maps];

  const [shape, pen] = useState(""),
    [erase, clear] = useState(0),
    [compare, pair] = useState(0);
  const other = tools.rounds.find((r) => r.number === compare);
  const focus = motion.deaths.find((d) => d.seconds * 1000 > ms - 650 && d.seconds * 1000 < ms + 3300);
  const follow = tools.director ? (focus?.attacker ?? focus?.victim ?? null) : manual;
  const advance = tools.advance;
  useEffect(() => {
    if (!advance || !tools.chain || highlight || !playing || ms < end) return;
    const timer = setTimeout(advance, 900);
    return () => clearTimeout(timer);
  }, [advance, tools.chain, highlight, playing, ms, end]);
  const frame = frameAt(motion, ms, follow, showTrails);
  const { casualties, visible, alive, bomb, result, followedPosition } = frame;
  const hasUtility = Boolean(motion.utility?.length || motion.projectiles?.length);
  const shownFloor =
    (tools.director && nuke && follow != null) || floorMode === "follow"
      ? followedPosition
        ? nukeFloor(followedPosition)
        : "upper"
      : floorMode;
  function followPlayer(player: number | null) {
    tools.direct(false);
    setFollow(player);
    const name = player === null ? undefined : normalizeDemoName(motion.players[player].name);
    onFollowChange(
      name && motion.players.filter((row) => normalizeDemoName(row.name) === name).length === 1 ? name : undefined,
    );
    if (nuke) setFloorMode(player === null ? "both" : "follow");
  }
  function seek(target: number, at?: Position, bringMap = true) {
    setCountdown(0);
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

  const moments = useMemo(() => roundEvents(motion), [motion]);
  const events = moments.filter((event) => feed === "all" || feed === event.kind);
  const timeline = moments.filter((event) => event.kind !== "utility");
  const previousEvent = timeline.findLast((event) => event.ms < ms);
  const nextEvent = timeline.find((event) => event.ms > ms);
  const aliveCT = visible.filter(({ id }) => motion.players[id].side === "CT").length;
  const aliveT = visible.length - aliveCT;

  const gear = economy?.players;
  const gap =
    gear?.length === 10 && gear.every((p) => p.loadout != null)
      ? gear.reduce((n, p) => n + (p.side === "CT" ? 1 : -1) * Math.min(6, p.loadout!.length), 0) / 5
      : 0;
  const snapshot = visible.flatMap(({ id, at }) => {
    const player = players.find((p) => normalizeDemoName(p.name) === normalizeDemoName(motion.players[id].name));
    if (!player || !calibration || (nuke && nukeFloor(at) !== (shownFloor === "lower" ? "lower" : "upper")))
      return [];
    const x = Math.round((at[0] - calibration.posX) / calibration.scale),
      y = Math.round((calibration.posY - at[1]) / calibration.scale);
    return x >= 0 && x <= 1024 && y >= 0 && y <= 1024 ? [[x, y, 0, player.steamId]] : [];
  });
  const chance = estimate(aliveCT, aliveT, !!bomb, gap);
  const pressure = useMemo(() => {
    const moments = [
      0,
      ...motion.deaths.map((d) => d.seconds * 1000),
      ...(motion.bomb ? [motion.bomb.ms] : []),
      end,
    ].sort((a, b) => a - b);
    return moments.map((t) => {
      const { visible, bomb } = frameAt(motion, t, null, false);
      const ct = visible.filter((v) => motion.players[v.id].side === "CT").length;
      return { t, y: 100 - (estimate(ct, visible.length - ct, !!bomb, gap) ?? 50) };
    });
  }, [motion, end, gap]);
  function togglePlayback() {
    setCountdown(0);
    if (ms >= end) setMs(0);
    if (!active) setClipEnd(undefined);
    setPlaying(!active);
  }

  return (
    <div
      className="round-playback"
      data-edge={aliveCT === aliveT ? "even" : aliveCT > aliveT ? "ct" : "t"}
      role="region"
      aria-label="2D map playback"
      tabIndex={0}
      onKeyDown={(event) => {
        const key = replayKey(event);
        if (key === " ") {
          event.preventDefault();
          togglePlayback();
        }
        if (key === "arrowleft" || key === "arrowright") {
          event.preventDefault();
          seek(Math.max(0, ms + (key === "arrowleft" ? -1000 : 1000)), undefined, false);
        }
        if (key === "l" && nuke) {
          event.preventDefault();
          setFloorMode(shownFloor === "both" ? "upper" : shownFloor === "upper" ? "lower" : "both");
        }
      }}
    >
      {highlight && clipEnd !== undefined && (
        <p className="round-highlight-status" role="status">
          {ms >= stopAt ? "Highlight ended" : active ? "Playing 2D highlight" : "2D highlight paused"} ·{" "}
          {highlight.name}
        </p>
      )}
      <details className="display-tools">
        <summary>Display & tactics</summary>
        {motion.facing?.some((f) => f.some((a) => a != null)) ? (
          <label>
            <input type="checkbox" checked={vision} onChange={(e) => cones(e.target.checked)} /> View directions ·
            approximate 90° arcs, ignore walls
          </label>
        ) : (
          <small>View direction wasn’t recorded in this demo.</small>
        )}
        <div className="pills">
          <label>
            <input type="checkbox" checked={tools.director} onChange={(e) => tools.direct(e.target.checked)} />{" "}
            Auto director
          </label>
          <label>
            <input type="checkbox" checked={tools.chain} onChange={(e) => tools.setChain(e.target.checked)} /> Next
            round automatically
          </label>
          <label>
            Compare{" "}
            <select value={compare} onChange={(e) => pair(+e.target.value)}>
              <option value={0}>Off</option>
              {tools.rounds
                .filter((r) => r.number !== round && (r.hasMotion || r.motion))
                .map((r) => (
                  <option key={r.number} value={r.number}>
                    Round {r.number}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Draw{" "}
            <select
              value={shape}
              onChange={(e) => {
                pen(e.target.value);
                setPlaying(false);
                setCountdown(0);
              }}
            >
              <option value="">Off</option>
              <option>Arrow</option>
              <option>Circle</option>
              <option>Line</option>
            </select>
          </label>
          <button onClick={() => clear(erase + 1)}>Clear sketch</button>
        </div>
        <small>
          Sketches stay on this round until you leave. Compare uses the same elapsed time. Director follows
          upcoming eliminations.
        </small>{" "}
        <div className="round-toolbar">
          {nuke && (
            <div className="view-tabs" role="group" aria-label="Nuke floor">
              {(["both", "upper", "lower"] as const).map((floor) => (
                <button
                  type="button"
                  key={floor}
                  aria-pressed={floorMode === floor}
                  onClick={() => setFloorMode(floor)}
                >
                  {floor === "both" ? "Both floors" : floor === "upper" ? "Upper" : "Lower"}
                </button>
              ))}
            </div>
          )}
          <label>
            Follow player{" "}
            <select
              value={follow ?? ""}
              onChange={(event) => {
                followPlayer(event.target.value === "" ? null : Number(event.target.value));
              }}
            >
              <option value="">Everyone</option>
              {motion.players.map((player, index) => (
                <option key={index} value={index}>
                  {player.name} ({player.side})
                </option>
              ))}
            </select>
          </label>
          <label>
            <input type="checkbox" checked={showNames} onChange={(event) => setShowNames(event.target.checked)} />{" "}
            Player names
          </label>
          <label>
            <input
              type="checkbox"
              checked={showTrails}
              onChange={(event) => setShowTrails(event.target.checked)}
            />{" "}
            Movement trails
          </label>
          {nuke && floorMode === "follow" && (
            <span className="nupix-muted">Following on the {shownFloor} floor</span>
          )}
        </div>
        {hasUtility && (
          <div className="round-utility__legend">
            <label>
              <input
                type="checkbox"
                checked={showUtility}
                onChange={(event) => setShowUtility(event.target.checked)}
              />{" "}
              Utility
            </label>
            {Object.entries(utilityStyles).map(([kind, { label, mark }]) => (
              <span key={kind} className={`round-utility--${kind}`}>
                <b>{mark}</b> {label}
              </span>
            ))}
          </div>
        )}
      </details>{" "}
      {ms >= end && economy?.winner ? (
        <div className="round-banner">
          {economy.winner} wins · {economy.winner === "CT" ? aliveCT : aliveT} surviving
        </div>
      ) : countdown ? (
        <div className="round-banner" key={countdown}>
          Round {round} · {countdown}
        </div>
      ) : aliveCT > 0 && aliveT > 0 && Math.min(aliveCT, aliveT) === 1 ? (
        <div className="round-banner">
          Clutch · {aliveCT} CT vs {aliveT} T
        </div>
      ) : null}
      {follow != null && (
        <button className="surface-button" aria-pressed={solo} onClick={() => isolate(!solo)}>
          {solo ? "Show everyone" : "Isolate " + motion.players[follow].name}
        </button>
      )}
      <div className="round-status" aria-label="Round status">
        <span className="round-playback__ct">
          <b>{aliveCT}</b> CT alive
        </span>
        <span className="round-playback__t">
          <b>{aliveT}</b> T alive
        </span>
        <span>
          {bomb
            ? result
              ? `Bomb ${result}`
              : `Bomb planted${bomb.site ? " at " + bomb.site : ""}`
            : "Bomb unplanted"}
        </span>
      </div>
      {chance != null && !result && ms < end && (
        <div
          className="odds"
          title="Heuristic estimate from players alive, bomb and starting equipment counts. Not a calibrated prediction."
        >
          <span style={{ width: chance + "%" }} />
          <b>
            CT {chance}% · estimate · T {100 - chance}%
          </b>
        </div>
      )}
      <details className="pressure">
        <summary>Round forecast · show full timeline</summary>
        <p>
          Estimated CT chance at each elimination or plant. Uses players alive, plant status and starting equipment
          counts where available. This is a heuristic and reveals later events.
        </p>
        <svg viewBox="0 0 500 104" role="img" aria-label="Estimated CT chance from round start to finish">
          <path stroke="#ffffff55" strokeDasharray="5" d="M0 50H500" />
          <path
            fill="none"
            stroke="#9ceaff"
            strokeWidth="3"
            d={pressure
              .map(({ t, y }, i) => (i ? "H" + (500 * t) / Math.max(1, end) + "V" + y : "M0 " + y))
              .join(" ")}
          />
          <line
            x1={(500 * ms) / Math.max(1, end)}
            x2={(500 * ms) / Math.max(1, end)}
            y1="0"
            y2="100"
            stroke="#ffb678"
            strokeWidth="2"
          />
        </svg>
      </details>
      <div data-clutch={Math.min(aliveCT, aliveT) === 1} className="round-playback__layout">
        <div
          data-pair={!!other}
          ref={mapPanel}
          className={`round-maps${nuke && shownFloor === "both" ? " round-maps--split" : ""}`}
        >
          <div className="primary-map">
            {other && <b className="parallel-title">Round {round} · Main</b>}
            <ReplayMap
              solo={solo}
              vision={vision}
              shape={shape}
              erase={erase}
              map={map}
              calibration={calibration}
              motion={motion}
              frame={frame}
              follow={follow}
              ms={ms}
              showNames={showNames}
              showUtility={showUtility}
              shownFloor={shownFloor}
            />
          </div>{" "}
          {other && (
            <Parallel key={compare} round={other} map={map} id={reportId} ms={ms} version={tools.version} />
          )}
        </div>
        <ReplayLiveScoreboard
          ms={ms}
          motion={motion}
          economy={economy}
          casualties={casualties}
          alive={alive}
          follow={follow}
          onFollow={followPlayer}
        />
      </div>{" "}
      <div className="transport-dock">
        <div className="round-playback__controls">
          {!active && ms === 0 && !highlight && (
            <button className="surface-button" onClick={() => setCountdown(countdown ? 0 : 3)}>
              {countdown ? "Cancel countdown" : "Count in"}
            </button>
          )}
          <div className="replay-transport" role="group" aria-label="Playback controls">
            <button
              type="button"
              aria-label="Back 15 seconds"
              disabled={ms <= 0}
              onClick={() => setMs((value) => Math.max(0, value - 15_000))}
            >
              −15s
            </button>
            <button
              type="button"
              aria-label="Back 5 seconds"
              disabled={ms <= 0}
              onClick={() => setMs((value) => Math.max(0, value - 5000))}
            >
              −5s
            </button>
            <button type="button" className="transport-play" onClick={togglePlayback}>
              {active ? "Pause" : ms >= end ? "Replay" : "Play"}
            </button>
            <button
              type="button"
              aria-label="Forward 5 seconds"
              disabled={ms >= end}
              onClick={() => {
                setCountdown(0);
                setMs((value) => Math.min(end, value + 5000));
              }}
            >
              +5s
            </button>
            <button
              type="button"
              aria-label="Forward 15 seconds"
              disabled={ms >= end}
              onClick={() => {
                setCountdown(0);
                setMs((value) => Math.min(end, value + 15_000));
              }}
            >
              +15s
            </button>
          </div>
          <span title="Elapsed time since freeze time ended">
            {time(ms)} / {time(end)}
          </span>
          <label>
            Speed{" "}
            <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
              <option value={0.5}>0.5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
            </select>
          </label>
        </div>
        <div className="round-seek">
          <input
            type="range"
            aria-label="Replay time"
            min="0"
            max={end}
            step="any"
            value={ms}
            aria-valuetext={`${time(ms)} of ${time(end)} elapsed`}
            onChange={(event) => seek(event.target.valueAsNumber, undefined, false)}
          />
          {timeline.length > 0 && (
            <div className="round-seek__marks" role="group" aria-label="Kills and bomb events on the timeline">
              {timeline.map((event, index) => (
                <button
                  type="button"
                  key={index}
                  data-kind={event.kind}
                  style={{ left: `clamp(11px, ${end ? (event.ms * 100) / end : 0}%, 100% - 11px)` }}
                  title={`${time(event.ms)} · ${event.label}`}
                  aria-label={`Jump to ${event.label} at ${time(event.ms)}`}
                  onClick={() => seek(event.ms, event.at, false)}
                >
                  {event.kind === "objective" ? "◆" : "×"}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {timeline.length > 0 && (
        <div className="round-seek__steps">
          <button
            className="surface-button"
            type="button"
            disabled={!previousEvent}
            onClick={() => previousEvent && seek(previousEvent.ms, previousEvent.at, false)}
          >
            ← Previous event
          </button>
          <button
            className="surface-button"
            type="button"
            disabled={!nextEvent}
            onClick={() => nextEvent && seek(nextEvent.ms, nextEvent.at, false)}
          >
            Next event →
          </button>
        </div>
      )}
      {reportId && (
        <div
          className="review-actions round-save-actions"
          role="group"
          aria-label="Save the current replay moment"
        >
          <ReplayEntryEditor
            kind="note"
            point={{ matchId: reportId, map, round, ms: Math.round(ms) }}
            pause={() => setPlaying(false)}
          />
          <ReplayEntryEditor
            kind="play"
            point={{ matchId: reportId, map, round, ms: Math.round(ms) }}
            pause={() => setPlaying(false)}
          />
        </div>
      )}
      {snapshot.length > 0 && (
        <a
          className="back-link"
          href={
            "#playbook?board=" +
            encodeURIComponent(
              JSON.stringify({
                map,
                lower: shownFloor === "lower",
                dots: snapshot,
                title: "Round " + round + " · " + time(ms),
              }),
            )
          }
        >
          Plan from this moment · {snapshot.length} players {nuke && shownFloor !== "lower" ? "(upper)" : ""} ↗
        </a>
      )}
      <RoundLab motion={motion} economy={economy} jump={seek} />
      <aside className="round-playback__kills" aria-label="Round events">
        <div className="round-event-heading">
          <h4>Round events</h4>
          <label className="sr-only" htmlFor="round-event-filter">
            Filter round events
          </label>
          <select id="round-event-filter" value={feed} onChange={(event) => setFeed(event.target.value)}>
            <option value="all">All events</option>
            <option value="kills">Kills</option>
            <option value="utility">Utility</option>
            <option value="objective">Objective</option>
          </select>
        </div>
        {motion.bomb && (
          <button type="button" className="round-bomb-jump" onClick={() => seek(motion.bomb!.ms, motion.bomb!.at)}>
            Jump to bomb plant · {time(motion.bomb.ms)}
          </button>
        )}
        {events.length ? (
          <ol>
            {events.map((event, index) => (
              <li key={index}>
                <button type="button" data-reached={event.ms <= ms} onClick={() => seek(event.ms, event.at)}>
                  <span>
                    {time(event.ms)} · {event.detail}
                    {nuke && event.at ? ` · ${nukeFloor(event.at)}` : ""}
                  </span>
                  <strong>{event.label}</strong>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p>No events of this type in this round.</p>
        )}
      </aside>
      {calibration && (
        <small>
          Minimaps by <a href="https://setpos.gg">setpos.gg</a>
          {nuke && (
            <>
              {" "}
              · <a href="https://github.com/MurkyYT/cs2-map-icons">Lower radar by Valve</a>
            </>
          )}
        </small>
      )}
    </div>
  );
}

export default function RoundPlayback({
  map,
  round,
  reportId,
  version,
  highlight,
  startMs,
  tools,
  followedName,
  onFollowChange,
}: FollowOptions & {
  map: string;
  round: Round;
  reportId?: string;
  version?: number;
  highlight?: Highlight;
  startMs?: number;
}) {
  const {
    data: motion,
    error,
    retry,
  } = useResource<Motion>(
    reportId && round.hasMotion && !round.motion
      ? "/replay-data/" + reportId + "/v" + version + "/" + round.number + ".json"
      : undefined,
  );
  const data = round.motion ?? motion;
  if (data?.frames.some((frame) => frame.length > 1)) {
    return (
      <Playback
        tools={tools}
        map={map}
        motion={data}
        economy={round.economy}
        highlight={highlight}
        startMs={startMs}
        reportId={reportId}
        round={round.number}
        followedName={followedName}
        onFollowChange={onFollowChange}
      />
    );
  }
  return error ? (
    <div className="match-review__message">
      <p role="status">Couldn’t load 2D playback.</p>
      <button type="button" className="surface-button" onClick={retry}>
        Retry round
      </button>
    </div>
  ) : (
    <p role="status">
      {round.hasMotion && !motion ? "Loading 2D playback…" : "2D playback is unavailable for this round."}
    </p>
  );
}
