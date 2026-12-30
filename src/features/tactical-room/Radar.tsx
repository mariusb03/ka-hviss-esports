import { useMemo, useState } from "react";
import maps from "../../replay/maps.json";
import { nukeFloor } from "../../replay/motion";
import { roundMomentLink } from "../../replay/round-insights";
import type { Position } from "../../replay/review";
import { moments, participants, type Layer, type Sample, type Side } from "./evidence";

type Props = {
  pins: Record<"A" | "B", Position[]>;
  samples: Sample[];
  team: string[];
  layer: Layer;
  who: string;
  map: string;
  lower: boolean;
  side?: Side;
};
function project({ pins, samples, team, layer, who, map, lower, side }: Props) {
  const bounds = maps[map as keyof typeof maps];
  function point(p: Position) {
    if (map === "de_nuke" && (nukeFloor(p) === "lower") !== lower) return;
    const x = (p[0] - bounds.posX) / bounds.scale,
      y = (bounds.posY - p[1]) / bounds.scale;
    if (x >= 0 && x <= 1024 && y >= 0 && y <= 1024) return { x, y };
  }
  const cells = new Map<string, number>(),
    paths: string[] = [];
  let count = 0;
  const events = samples.flatMap((s) => {
    if (layer !== "Positions" && layer !== "Routes")
      return moments(s, team, layer, who, side).flatMap((e) => {
        const xy = point(e.at);
        return xy ? [{ ...e, ...xy }] : [];
      });
    for (const p of participants(s, team)) {
      if ((who && who !== p.id) || (side && p.side !== side)) continue;
      let path = "",
        drawing = false,
        last = -1000;
      const end = s.motion.deaths.find((d) => d.victim === p.i);
      for (const [ms, ...frame] of s.motion.frames) {
        if (end && ms >= end.seconds * 1000) break;
        if (ms - last < 500) continue;
        last = ms;
        const pos = frame.find((a) => a[0] === p.i);
        const xy = pos && point([pos[1], pos[2], pos[3]]);
        if (!xy) {
          drawing = false;
          continue;
        }
        count++;
        if (layer === "Routes") {
          path += (drawing ? "L" : "M") + Math.round(xy.x) + " " + Math.round(xy.y);
          drawing = true;
        } else {
          const key = [xy.x, xy.y].map((v) => Math.floor(v / 16) * 16 + 8).join(",");
          cells.set(key, (cells.get(key) ?? 0) + 1);
        }
      }
      if (path) paths.push(path);
    }
    return [];
  });
  const sites = Object.entries(pins).flatMap(([site, spots]) => {
    const points = spots.flatMap((at) => point(at) ?? []);
    if (!points.length) return [];
    return [
      {
        site,
        x: points.reduce((a, p) => a + p.x, 0) / points.length,
        y: points.reduce((a, p) => a + p.y, 0) / points.length,
      },
    ];
  });
  return { sites, cells, paths, count: count + events.length, events };
}
export default function Radar(props: Props & { compare: boolean }) {
  const { pins, samples, team, layer, who, map, lower, side, compare } = props;
  const plots = useMemo(
    () =>
      (compare ? (["CT", "T"] as const) : [side]).map((side) => ({
        side,
        ...project({ pins, samples, team, layer, who, map, lower, side }),
      })),
    [pins, samples, team, layer, who, map, lower, side, compare],
  );
  const peak = Math.max(1, ...plots.flatMap((p) => Array.from(p.cells.values())));
  return (
    <div className={compare ? "heat-pair" : "heat-single"}>
      {plots.map((p) => (
        <Board key={p.side ?? "both"} plot={p} peak={peak} map={map} lower={lower} layer={layer} />
      ))}
    </div>
  );
}
function Board({
  plot,
  peak,
  map,
  lower,
  layer,
}: {
  plot: ReturnType<typeof project> & { side?: Side };
  peak: number;
  map: string;
  lower: boolean;
  layer: Layer;
}) {
  const { events, cells, count, paths, side } = plot;
  const [index, set] = useState(0);
  const cursor = index % Math.max(events.length, 1),
    active = events[cursor];
  const id = "density-" + (side ?? "both");
  return (
    <div className="tac-board">
      <div className="tac-caption">
        <strong>
          {side ?? (layer === "Utility" ? "Both teams" : "Both sides")} · {count.toLocaleString()}{" "}
          {active ? "events" : "samples"}
        </strong>
        {cells.size > 0 ? (
          <span>Scale max · {peak} per cell</span>
        ) : (
          active && (
            <span>
              {cursor + 1} / {events.length}
            </span>
          )
        )}
      </div>
      <svg
        viewBox="0 0 1024 1024"
        role="img"
        aria-label={layer + " · " + count + " samples"}
        className={active ? "tac-active" : ""}
        onClick={(e) => {
          if (!active) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = ((e.clientX - r.left) * 1024) / r.width,
            y = ((e.clientY - r.top) * 1024) / r.height;
          const distance = (i: number) => Math.hypot(events[i].x - x, events[i].y - y);
          set(events.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), 0));
        }}
      >
        <image
          width="1024"
          height="1024"
          opacity=".82"
          href={"/replay-maps/" + (lower ? "nuke-lower" : map.slice(3)) + ".png"}
        />
        <defs>
          <radialGradient id={id}>
            <stop stopColor="#fff9b8" />
            <stop offset=".35" stopColor="#ff8945" />
            <stop offset="1" stopColor="#ff411a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="tac-density">
          {Array.from(cells, ([key, value]) => {
            const [x, y] = key.split(",");
            return (
              <circle
                key={key}
                cx={x}
                cy={y}
                r={24}
                fill={"url(#" + id + ")"}
                opacity={0.24 + 0.76 * Math.sqrt(value / peak)}
              />
            );
          })}
        </g>
        {paths.map((d, i) => (
          <path
            pathLength="1"
            key={i}
            d={d}
            fill="none"
            stroke="#80ffff"
            strokeWidth={3}
            opacity={paths.length > 10 ? 0.18 : 0.85}
          />
        ))}
        {plot.sites.map(({ site, x, y }) => (
          <g key={site} transform={`translate(${x} ${y})`}>
            <circle r={60} fill="#ffd57017" stroke="#ffcf73" strokeWidth={3} strokeDasharray="10 8" />
            <text
              textAnchor="middle"
              y="-64"
              fontSize="40"
              fontWeight="900"
              fill="#ffdf98"
              stroke="#001322"
              strokeWidth="9"
              paintOrder="stroke"
            >
              {site}
            </text>
          </g>
        ))}
        {events.map((e, i) => (
          <circle
            key={i}
            cx={e.x}
            cy={e.y}
            r={layer === "Utility" ? 6 : 11}
            fill={e.label.startsWith("Lost") ? "#ff916d" : "#6bffe4"}
            stroke="#03131f"
            strokeWidth="3"
          />
        ))}
        {active && (
          <g key={cursor} transform={`translate(${active.x} ${active.y})`}>
            <circle className="tac-ping" r="27" fill="none" stroke="#fff" strokeWidth="5" />
            <circle r="15" fill="#ffd26b" stroke="#051620" strokeWidth="4" />
          </g>
        )}
      </svg>
      {active ? (
        <div className="tac-moment">
          <button aria-label="Previous moment" onClick={() => set((cursor + events.length - 1) % events.length)}>
            ‹
          </button>
          <a href={roundMomentLink(active.key, active.round, active.ms - 2500)}>
            <b>{active.label}</b>R{active.round} · {Math.floor(active.ms / 1000)}s · Replay ↗
          </a>
          <button aria-label="Next moment" onClick={() => set((cursor + 1) % events.length)}>
            ›
          </button>
        </div>
      ) : (
        <p>
          {count ? "Movement sampled every half second." : "No samples here. Try another player, side or floor."}
        </p>
      )}
    </div>
  );
}
