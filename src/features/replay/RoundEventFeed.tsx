import { useState } from "react";
import { roundClock as time } from "../../replay/clock";
import { nukeFloor } from "../../replay/motion";
import type { roundEvents } from "../../replay/playback";
import type { Motion, Position } from "../../replay/review";

export default function RoundEventFeed({
  moments,
  bomb,
  nuke,
  ms,
  seek,
}: {
  moments: ReturnType<typeof roundEvents>;
  bomb: Motion["bomb"];
  nuke: boolean;
  ms: number;
  seek: (ms: number, at?: Position) => void;
}) {
  const [feed, setFeed] = useState("all");
  const events = moments.filter((event) => feed === "all" || feed === event.kind);
  const current = events.findLast((event) => event.ms <= ms);
  return (
    <aside className="round-playback__kills" aria-label="Round events">
      <div className="round-event-heading">
        <h4>Round events</h4>
        <label className="sr-only" htmlFor="round-event-filter">
          Filter round events
        </label>
        <select id="round-event-filter" value={feed} onChange={(event) => setFeed(event.target.value)}>
          <option value="all">All events</option>
          <option value="kills">Kills</option>
          <option value="damage">HP losses</option>
          <option value="utility">Utility</option>
          <option value="objective">Objective</option>
        </select>
      </div>
      {feed === "damage" && (
        <small>
          Sampled changes while alive. Lethal hits appear under Kills. Older demos may lack health data.
        </small>
      )}
      {bomb && (feed === "all" || feed === "objective") && (
        <button type="button" className="round-bomb-jump" onClick={() => seek(bomb.ms, bomb.at)}>
          Jump to bomb plant · {time(bomb.ms)}
        </button>
      )}
      {events.length ? (
        <ol>
          {events.map((event, index) => (
            <li key={index}>
              <button
                type="button"
                aria-current={event === current ? "step" : undefined}
                data-kind={event.kind}
                data-reached={event.ms <= ms}
                onClick={() => seek(event.ms, event.at)}
              >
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
  );
}
