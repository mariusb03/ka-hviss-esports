import { ArrowCounterClockwiseIcon, PlayIcon } from "@phosphor-icons/react";
import { roundClock } from "../../replay/clock";
import type { roundEvents, PlaybackFrame } from "../../replay/playback";
import type { Motion, Position } from "../../replay/review";
import { normalizeDemoName } from "../../replay/review";
import { players } from "../../data/players";
import { portrait } from "../../data/stage";
import "./RoundPulse.css";

function Strength({ side, alive, total }: { side: "CT" | "T"; alive: number; total: number }) {
  return (
    <div className="team-strength" data-side={side}>
      <div>
        <b key={alive}>{alive}</b> {side} alive
      </div>
      <div aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <i key={index} data-up={index < alive} />
        ))}
      </div>
    </div>
  );
}

export function RoundPulse({
  motion,
  ct,
  t,
  ms,
  frame,
  play,
  timeline,
  seek,
}: {
  motion: Motion;
  ct: number;
  t: number;
  ms: number;
  frame: PlaybackFrame;
  play: () => void;
  timeline: ReturnType<typeof roundEvents>;
  seek: (ms: number, at?: Position, bringMap?: boolean) => void;
}) {
  const { bomb, result } = frame;
  const previous = timeline.findLast((e) => e.ms <= ms);
  const event = previous ?? timeline[0];
  const death =
    event?.kind === "kills"
      ? motion.deaths.find((d) => Math.ceil(d.seconds * 1000) === event.ms && d.at === event.at)
      : undefined;
  const killer = death?.attacker != null ? motion.players[death.attacker] : undefined;
  const member = killer && players.find((p) => normalizeDemoName(p.name) === normalizeDemoName(killer.name));
  const totalCT = motion.players.filter((p) => p.side === "CT").length;
  return (
    <>
      <div className="round-pulse" role="group" aria-label="Round status">
        <Strength side="CT" alive={ct} total={totalCT} />
        <div className="pulse-clock" data-planted={!!bomb && !result}>
          <b title="Elapsed time">{roundClock(ms)}</b>
          <small>
            {result
              ? "Bomb " + result
              : bomb
                ? "Planted" + (bomb.site ? " · " + bomb.site : "")
                : "Bomb unplanted"}
          </small>
        </div>
        <Strength side="T" alive={t} total={motion.players.length - totalCT} />
      </div>
      {event && (
        <button
          type="button"
          className="replay-cut"
          data-kind={event.kind}
          onClick={() => {
            seek(Math.max(0, event.ms - 2500), event.at);
            play();
          }}
        >
          <span key={event.ms + "-" + event.label}>
            {member && <img {...portrait(member)} alt="" />}
            <span>
              <small>
                {previous ? "Last" : "First"} {event.kind === "kills" ? "kill" : "objective"} ·{" "}
                {roundClock(event.ms)} · {event.detail.replaceAll("_", " ")}
              </small>
              <strong>{event.label}</strong>
            </span>
          </span>
          {previous ? (
            <ArrowCounterClockwiseIcon aria-hidden="true" />
          ) : (
            <PlayIcon weight="fill" aria-hidden="true" />
          )}
          <span className="sr-only">Play with lead-in</span>
        </button>
      )}
    </>
  );
}
