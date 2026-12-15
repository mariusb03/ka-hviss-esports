import { useMemo } from "react";
import { utilityStyles, type Floor } from "../../replay/playback";
import type { Motion, Round } from "../../replay/review";
import type { useRoundView } from "./useRoundView";

export default function RoundDisplayTools({
  motion,
  round,
  tools,
  nuke,
  view,
  shownFloor,
  compare,
  pair,
  shape,
  pen,
  erase,
  clear,
  pauseForDrawing,
}: {
  motion: Motion;
  round: number;
  tools: {
    director: boolean;
    direct: (enabled: boolean) => void;
    chain: boolean;
    setChain: (chain: boolean) => void;
    rounds: Round[];
  };
  nuke: boolean;
  view: ReturnType<typeof useRoundView>;
  shownFloor: Floor | "both";
  compare: number;
  pair: (number: number) => void;
  shape: string;
  pen: (shape: string) => void;
  erase: number;
  clear: (revision: number) => void;
  pauseForDrawing: () => void;
}) {
  const {
    follow,
    followPlayer,
    floorMode,
    setFloorMode,
    vision,
    cones,
    showUtility,
    setShowUtility,
    showNames,
    setShowNames,
    showTrails,
    setShowTrails,
  } = view;
  const hasUtility = Boolean(motion.utility?.length || motion.projectiles?.length);
  const hasFacing = useMemo(() => motion.facing?.some((frame) => frame.some((angle) => angle != null)), [motion]);
  return (
    <details className="display-tools">
      <summary>Display & tactics</summary>
      {hasFacing ? (
        <label>
          <input type="checkbox" checked={vision} onChange={(e) => cones(e.target.checked)} /> View directions ·
          approximate 90° arcs, ignore walls
        </label>
      ) : (
        <small>View direction wasn’t recorded in this demo.</small>
      )}
      <div className="pills">
        <label>
          <input type="checkbox" checked={tools.director} onChange={(e) => tools.direct(e.target.checked)} /> Auto
          director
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
              pauseForDrawing();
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
        Sketches stay on this round until you leave. Compare uses the same elapsed time. Director follows upcoming
        eliminations.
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
          <input type="checkbox" checked={showTrails} onChange={(event) => setShowTrails(event.target.checked)} />{" "}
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
    </details>
  );
}
