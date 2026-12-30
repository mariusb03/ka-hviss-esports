import ScrollRow from "../../components/ScrollRow";
import { portrait } from "../../data/stage";
import { roundClock } from "../../replay/clock";
import { categories, type Impact, type ImpactEvent } from "./player-impact";
import { useLayoutEffect, useRef } from "react";
import "./player-impact.css";

function useCenteredChip(selector: string, selection: string) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const selected = box.current?.querySelector<HTMLElement>(selector);
    const row = selected?.parentElement;
    if (!selected || !row) return;
    function center() {
      if (row && selected) row.scrollLeft = selected.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2;
    }
    center();
    const observer = new ResizeObserver(center);
    observer.observe(row);
    return () => observer.disconnect();
  }, [selector, selection]);
  return box;
}

export function ImpactPicker({
  tracks,
  active,
  choose,
}: {
  tracks: Impact[];
  active?: Impact;
  choose: (track?: Impact) => void;
}) {
  const box = useCenteredChip(".impact-players [aria-pressed=true]", active?.player.steamId ?? "team");
  return (
    <div className="impact-picker" ref={box}>
      <b className="impact-label">Player impact</b>
      <div className="impact-roster" role="group" aria-label="Player impact">
        <button aria-pressed={!active} onClick={() => choose()}>
          Team
        </button>
        <ScrollRow subject="impact players" className="impact-players">
          {tracks.map((t) => (
            <button key={t.player.steamId} aria-pressed={t === active} onClick={() => choose(t)}>
              <img {...portrait(t.player)} alt="" />
              <span>
                {t.player.name}
                <small>
                  {t.events.length} {t.events.length === 1 ? "moment" : "moments"}
                </small>
              </span>
            </button>
          ))}
        </ScrollRow>
      </div>
    </div>
  );
}

export function ImpactMoments({
  track,
  active,
  choose,
}: {
  track: Impact;
  active?: ImpactEvent;
  choose: (e: ImpactEvent) => void;
}) {
  const index = active ? track.events.indexOf(active) : -1;
  const box = useCenteredChip("[aria-current=step]", track.player.steamId + "-" + index);
  return (
    <div className="impact-moments" ref={box}>
      <div className="impact-types" role="group" aria-label={track.player.name + " impact totals"}>
        {categories.map((kind) => {
          const group = track.events.filter((e) => e.kind === kind);
          const next = group.find((e) => track.events.indexOf(e) > index) ?? group[0];
          return (
            <button
              key={kind}
              disabled={!next}
              data-event={kind}
              aria-pressed={active?.kind === kind}
              onClick={() => choose(next)}
            >
              <b>{group.length}</b>
              {kind}
            </button>
          );
        })}
      </div>
      {track.events.length ? (
        <ScrollRow subject="player moments" className="impact-cuts" role="group" aria-label="Player moments">
          {track.events.map((e, i) => (
            <button
              key={i}
              aria-current={active === e ? "step" : undefined}
              onClick={() => choose(e)}
              data-event={e.kind}
            >
              <b>R{e.round}</b>
              {e.kind} · {roundClock(e.ms)}
            </button>
          ))}
        </ScrollRow>
      ) : (
        <small>No opening kills, trades, multikills or recorded clutches.</small>
      )}
    </div>
  );
}
