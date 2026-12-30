import { players } from "../../data/players";
import { portrait } from "../../data/stage";
import RoundScoreboard from "../../components/RoundScoreboard";
import { MomentActions } from "./MomentActions";
import RoundBreakdown from "./RoundBreakdown";
import { RoundPulse } from "./RoundPulse";
import { RoundLab } from "../../components/Academy";
import ReplayLiveScoreboard from "../../components/ReplayLiveScoreboard";
import { ReplayEntryEditor } from "../../components/ReplayEntry";
import LiveOdds from "./LiveOddsPanel";
import type { OddsContext } from "./live-odds";
import { roundEvents, roundDuration, frameAt } from "../../replay/playback";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Motion, Position, Round, RoundEconomy } from "../../replay/review";
import type { Highlight } from "../../replay/highlights";
import { replayKey } from "../../replay/replay-key";
import maps from "../../replay/maps.json";
import { Parallel } from "./Parallel";
import ReplayMap from "./ReplayMap";
import RoundDisplayTools from "./RoundDisplayTools";
import RoundTransport, { PlayControls } from "./RoundTransport";
import RoundEventFeed from "./RoundEventFeed";
import { useRoundPlayback } from "./useRoundPlayback";
import { useRoundView } from "./useRoundView";
import { aliveSides, effectiveFloor } from "./round-selectors";

export type FollowOptions = {
  tools: {
    blind?: boolean;
    openBreakdown?: boolean;
    pov?: { src?: string; label: string; href: string };
    odds?: OddsContext;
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
  const view = useRoundView(
    motion,
    ms,
    nuke,
    !tools.blind && tools.director,
    tools.direct,
    followedName,
    onFollowChange,
    tools.blind ? undefined : startMs,
  );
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
  const { casualties, visible, alive, followedPosition } = frame;
  const shownFloor = effectiveFloor(nuke, !tools.blind && tools.director, follow, floorMode, followedPosition);
  function seek(target: number, at?: Position, bringMap = true) {
    playback.seek(target);
    if (
      at &&
      !tools.blind &&
      document.documentElement.dataset.reduce !== "true" &&
      matchMedia("(prefers-reduced-motion:no-preference)").matches
    )
      mapPanel.current?.animate(
        [
          { outline: "3px solid var(--accent)", outlineOffset: "-6px" },
          { outline: "1px solid transparent", outlineOffset: "0" },
        ],
        { duration: 300 },
      );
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
  const timeline = useMemo(
    () => moments.filter((event) => event.kind === "kills" || event.kind === "objective"),
    [moments],
  );
  const selectedRound = tools.rounds.find((r) => r.number === round);
  const povPlayer = tools.pov && players.find((p) => p.name === tools.pov?.label);
  const { ct: aliveCT, t: aliveT } = aliveSides(motion, visible);
  return (
    <div
      className="round-playback"
      data-playing={active}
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
      <div className="radar-tools">
        <PlayControls playback={playback} end={end} />
        {nuke && (
          <div className="view-tabs floor-tabs" role="group" aria-label="Nuke floor">
            {(["both", "upper", "lower"] as const).map((floor) => (
              <button
                type="button"
                key={floor}
                aria-pressed={shownFloor === floor}
                onClick={() => setFloorMode(floor)}
              >
                {floor === "both" ? "Both floors" : floor === "upper" ? "Upper" : "Lower"}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="round-focus">
        <h3>Round {round}</h3>
        {!tools.blind && selectedRound && (
          <RoundBreakdown
            initiallyOpen={tools.openBreakdown}
            round={selectedRound}
            motion={motion}
            map={map}
            ms={ms}
            play={(time, at) => {
              seek(Math.max(0, time - 2500), at);
              playback.toggle();
              if (!matchMedia("(max-width: 670px)").matches)
                requestAnimationFrame(() => mapPanel.current?.scrollIntoView({ block: "nearest" }));
            }}
          />
        )}
        <RoundPulse
          motion={motion}
          play={playback.toggle}
          ct={aliveCT}
          t={aliveT}
          ms={ms}
          frame={frame}
          timeline={tools.blind ? [] : timeline}
          seek={seek}
        />
        {!tools.blind && tools.pov && (
          <a className="round-pov" href={tools.pov.href}>
            {tools.pov.src && <img alt="" src={tools.pov.src} />}
            {povPlayer && (
              <span className="pov-cutout">
                <img {...portrait(povPlayer)} alt="" />
              </span>
            )}
            <b>▶ Watch POV · {tools.pov.label}</b>
          </a>
        )}
        {!tools.blind && (
          <details className="event-drawer" open={!matchMedia("(max-width:700px)").matches}>
            <summary>Round events</summary>
            <RoundEventFeed moments={moments} bomb={motion.bomb} nuke={nuke} ms={ms} seek={seek} />
          </details>
        )}
      </div>
      {!tools.blind && (
        <LiveOdds motion={motion} economy={economy} context={tools.odds} ms={ms} seek={playback.seek} />
      )}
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
      </div>
      <RoundTransport
        frames={motion.frames}
        playback={playback}
        end={end}
        highlight={!!highlight}
        timeline={tools.blind ? [] : timeline}
        seek={seek}
      />
      <div className="round-sides">
        <ReplayLiveScoreboard
          ms={ms}
          motion={motion}
          economy={economy}
          casualties={casualties}
          alive={alive}
          follow={follow}
          onFollow={followPlayer}
        />
      </div>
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
      />
      {reportId && (
        <details className="moment-drawer" open={!matchMedia("(max-width:700px)").matches}>
          <summary>Notes, sharing & map export</summary>
          <div
            className="review-actions round-save-actions"
            role="group"
            aria-label="Save the current replay moment"
          >
            <MomentActions
              panel={mapPanel}
              round={round}
              ms={ms}
              id={reportId}
              pause={() => playback.pause(true)}
            />
            <ReplayEntryEditor
              kind="note"
              point={{ matchId: reportId, map, round, ms: Math.round(ms) }}
              pause={() => playback.pause()}
            />
          </div>
        </details>
      )}
      {!tools.blind && (
        <details className="replay-insights">
          <summary>Round analysis &amp; events</summary> <RoundLab motion={motion} economy={economy} jump={seek} />
        </details>
      )}
      {!tools.blind && economy && (
        <details className="replay-insights">
          <summary>Scoreboard, purchases & economy</summary>
          <button className="surface-button" onClick={() => seek(0)}>
            View starting positions
          </button>
          <RoundScoreboard economy={economy} />
        </details>
      )}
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
