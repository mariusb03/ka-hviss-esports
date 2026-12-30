import { PlayIcon, PauseIcon, ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { roundClock as time } from "../../replay/clock";
import type { Frame, Position } from "../../replay/review";
import type { roundEvents } from "../../replay/playback";
import type { useRoundPlayback } from "./useRoundPlayback";
import { timelineNeighbors } from "./round-selectors";

export function PlayControls({ playback, end }: { playback: ReturnType<typeof useRoundPlayback>; end: number }) {
  const { ms, active, toggle: togglePlayback, jump } = playback;
  return (
    <div className="replay-transport" role="group" aria-label="Playback controls">
      <button type="button" aria-label="Back 15 seconds" disabled={ms <= 0} onClick={() => jump(-15_000)}>
        −15s
      </button>
      <button type="button" aria-label="Back 5 seconds" disabled={ms <= 0} onClick={() => jump(-5000)}>
        −5s
      </button>
      <button type="button" className="transport-play" onClick={togglePlayback}>
        {active ? (
          <PauseIcon aria-hidden="true" weight="fill" />
        ) : ms >= end ? (
          <ArrowCounterClockwiseIcon aria-hidden="true" />
        ) : (
          <PlayIcon aria-hidden="true" weight="fill" />
        )}
        {active ? "Pause" : ms >= end ? "Replay" : "Play"}
      </button>
      <button type="button" aria-label="Forward 5 seconds" disabled={ms >= end} onClick={() => jump(5000)}>
        +5s
      </button>
      <button type="button" aria-label="Forward 15 seconds" disabled={ms >= end} onClick={() => jump(15_000)}>
        +15s
      </button>
    </div>
  );
}

export default function RoundTransport({
  frames,
  playback,
  end,
  highlight,
  timeline,
  seek,
}: {
  frames: Frame[];
  playback: ReturnType<typeof useRoundPlayback>;
  end: number;
  highlight: boolean;
  timeline: ReturnType<typeof roundEvents>;
  seek: (ms: number, at?: Position, bringMap?: boolean) => void;
}) {
  const { ms, active, countdown, speed, setSpeed, toggleCountdown } = playback;
  const { previousEvent, nextEvent } = timelineNeighbors(timeline, ms);
  function step(direction: number) {
    const sample = direction === 1 ? frames.find(([t]) => t > ms) : frames.findLast(([t]) => t < ms);

    seek(sample?.[0] ?? (direction === 1 ? end : 0), undefined, false);
  }
  return (
    <>
      <div className="transport-dock">
        <div className="round-playback__controls">
          {!active && ms === 0 && !highlight && (
            <button className="surface-button" onClick={toggleCountdown}>
              {countdown ? "Cancel countdown" : "Count in"}
            </button>
          )}
          <div className="sample-step" role="group" aria-label="Step through captured positions">
            <button type="button" disabled={ms <= 0} aria-label="Previous frame" onClick={() => step(-1)}>
              ‹
            </button>
            <output aria-live="off">{(ms / 1000).toFixed(2)}s</output>
            <button type="button" disabled={ms >= end} aria-label="Next frame" onClick={() => step(1)}>
              ›
            </button>
          </div>
          <span title="Elapsed time since freeze time ended">
            {time(ms)} / {time(end)}
          </span>
          <label>
            Speed{" "}
            <select
              value={speed}
              onChange={(event) =>
                setSpeed(event.target.value === "0.5" ? 0.5 : event.target.value === "2" ? 2 : 1)
              }
            >
              <option value={0.5}>0.5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
            </select>
          </label>
        </div>
        <div className="round-seek">
          <div className="cut-progress" aria-hidden="true">
            <i style={{ transform: "scaleX(" + (end ? ms / end : 0) + ")" }} />
          </div>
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
              <div className="event-ticks" aria-hidden="true">
                {timeline.map((event, index) => (
                  <i key={index} style={{ left: (end ? (event.ms * 100) / end : 0) + "%" }} />
                ))}
              </div>
              {timeline.map((event, index) => (
                <button
                  type="button"
                  key={index}
                  data-kind={event.kind}
                  title={`${time(event.ms)} · ${event.label}`}
                  aria-label={`Jump to ${event.label} at ${time(event.ms)}`}
                  onClick={() => seek(event.ms, event.at, false)}
                >
                  {event.kind === "objective" ? "◆" : "×"} {time(event.ms)}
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
    </>
  );
}
