import { RoundLab } from "../../components/Academy";
import ReplayLiveScoreboard from "../../components/ReplayLiveScoreboard";
import { ReplayEntryEditor } from "../../components/ReplayEntry";
import { estimate } from "../../data/career";
import { roundClock as time } from "../../replay/clock";
import { roundEvents, roundDuration, frameAt } from "../../replay/playback";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Motion, Position, Round, RoundEconomy } from "../../replay/review";
import type { Highlight } from "../../replay/highlights";
import { replayKey } from "../../replay/replay-key";
import maps from "../../replay/maps.json";
import { Parallel } from "./Parallel";
import ReplayMap from "./ReplayMap";
import RoundDisplayTools from "./RoundDisplayTools";
import RoundTransport from "./RoundTransport";
import RoundEventFeed from "./RoundEventFeed";
import { useRoundPlayback } from "./useRoundPlayback";
import { useRoundView } from "./useRoundView";
import { aliveSides, effectiveFloor, loadoutGap, mapSnapshot, roundPressure } from "./round-selectors";

export type FollowOptions = {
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

export default function RoundPlayer({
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
  const playback = useRoundPlayback({
    end,
    highlight,
    startMs,
    autoStart: tools.autoStart,
    chain: tools.chain,
    advance: tools.advance,
  });
  const { ms, active, countdown, clipEnd, stopAt, speed } = playback;
  const nuke = map === "de_nuke";
  const view = useRoundView(motion, ms, nuke, tools.director, tools.direct, followedName, onFollowChange);
  const {
    follow,
    followPlayer,
    floorMode,
    setFloorMode,
    solo,
    isolate,
    vision,
    showUtility,
    showNames,
    showTrails,
  } = view;
  useEffect(() => {
    try {
      sessionStorage.setItem("nu:speed", String(speed));
      if (map === "de_nuke" && floorMode !== "follow") sessionStorage.setItem("nu:floor", floorMode);
    } catch {
      /*session*/
    }
  }, [map, speed, floorMode]);
  const mapPanel = useRef<HTMLDivElement>(null);
  const calibration = maps[map as keyof typeof maps];
  const [shape, pen] = useState(""),
    [erase, clear] = useState(0),
    [compare, pair] = useState(0);
  const other = tools.rounds.find((r) => r.number === compare);
  const frame = frameAt(motion, ms, follow, showTrails);
  const { casualties, visible, alive, bomb, result, followedPosition } = frame;
  const shownFloor = effectiveFloor(nuke, tools.director, follow, floorMode, followedPosition);
  function seek(target: number, at?: Position, bringMap = true) {
    playback.seek(target);
    const floor = view.floorForSeek(at);
    if (bringMap && window.matchMedia("(max-width: 670px)").matches) {
      requestAnimationFrame(() => {
        const map = mapPanel.current;
        const target = floor ? map?.querySelector(`[data-floor="${floor}"]`)?.closest("figure") : map;
        (target ?? map)?.scrollIntoView({ block: "start" });
      });
    }
  }

  const moments = useMemo(() => roundEvents(motion), [motion]);
  const timeline = useMemo(() => moments.filter((event) => event.kind !== "utility"), [moments]);
  const { ct: aliveCT, t: aliveT } = aliveSides(motion, visible);
  const { gap, pressure } = useMemo(() => {
    const gap = loadoutGap(economy?.players);
    return { gap, pressure: roundPressure(motion, end, gap) };
  }, [motion, end, economy?.players]);
  const snapshot = mapSnapshot(motion, visible, calibration, nuke, shownFloor);
  const chance = estimate(aliveCT, aliveT, !!bomb, gap);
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
          playback.toggle();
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
      <RoundDisplayTools
        motion={motion}
        round={round}
        tools={tools}
        view={view}
        nuke={nuke}
        shownFloor={shownFloor}
        compare={compare}
        pair={pair}
        shape={shape}
        pen={pen}
        erase={erase}
        clear={clear}
        pauseForDrawing={() => playback.pause(true)}
      />{" "}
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
      <RoundTransport playback={playback} end={end} highlight={!!highlight} timeline={timeline} seek={seek} />
      {reportId && (
        <div
          className="review-actions round-save-actions"
          role="group"
          aria-label="Save the current replay moment"
        >
          <ReplayEntryEditor
            kind="note"
            point={{ matchId: reportId, map, round, ms: Math.round(ms) }}
            pause={() => playback.pause()}
          />
          <ReplayEntryEditor
            kind="play"
            point={{ matchId: reportId, map, round, ms: Math.round(ms) }}
            pause={() => playback.pause()}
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
      <RoundEventFeed moments={moments} bomb={motion.bomb} nuke={nuke} ms={ms} seek={seek} />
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
