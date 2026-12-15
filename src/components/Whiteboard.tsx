import { useState, useEffect } from "react";
import maps from "../replay/maps.json";
import { actions, marker, validPlan, type Plan } from "../data/board";
import { players } from "../data/players";
import { mapLabel } from "../data/match-format";
const key = "nupix:plans-v1";
function read() {
  try {
    const a = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (Array.isArray(a)) return a.filter(validPlan);
  } catch {
    /* blocked */
  }
  return [] as Plan[];
}
function initial(): Plan {
  try {
    const params = new URLSearchParams(location.hash.split("?")[1]);
    const v = JSON.parse(params.get("board") ?? "null");
    if (validPlan(v)) return v;
  } catch {
    /* invalid */
  }
  return { title: "", map: "de_mirage", lower: false, dots: [] };
}
export default function Whiteboard() {
  const [plan, set] = useState(initial),
    [saved, list] = useState(read),
    [who, select] = useState(players[0].steamId),
    [time, seek] = useState(0),
    [playing, run] = useState(false),
    [notice, say] = useState(""),
    [link, share] = useState("");
  const { dots, map, lower } = plan;
  const ended = time >= 120;
  useEffect(() => {
    if (!playing || ended) return;
    const id = setInterval(() => seek((t) => Math.min(120, t + 0.1)), 100);
    return () => clearInterval(id);
  }, [playing, ended]);
  function change(p: Partial<Plan>) {
    run(false);
    set({ ...plan, ...p });
    say("");
    share("");
  }
  function store(next: Plan[]) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      list(next);
      say("Library updated on this device.");
    } catch {
      say("Browser storage unavailable. Copy a link instead.");
    }
  }
  function add(x: number, y: number) {
    const t = Math.round(time);
    const keep = actions.includes(who) ? dots : dots.filter((d) => d[3] !== who || d[2] !== t);
    if (keep.length >= 120) {
      say("120 points reached. Undo a point first.");
      return;
    }
    change({ dots: [...keep, [Math.round(x), Math.round(y), t, who]] });
  }
  const path = (id: string) =>
    dots
      .filter((d) => d[3] === id)
      .sort((a, b) => a[2] - b[2])
      .map((d) => d.slice(0, 2).join(","))
      .join(" ");
  return (
    <details className="lab board" open={location.hash.includes("board=")}>
      <summary>Tactical whiteboard · {mapLabel(map)}</summary>
      <p>
        Choose a player and tap the radar. Move time forward and tap again to build a path. Utility markers last
        five seconds in this sketch. Import a starting position from any 2D replay.
      </p>
      <div className="board-layout">
        <div>
          <svg
            viewBox="0 0 1024 1024"
            role="img"
            aria-label="Tactical plan"
            onClick={(e) => {
              const xy = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                e.currentTarget.getScreenCTM()!.inverse(),
              );
              add(xy.x, xy.y);
            }}
          >
            <image
              width="1024"
              height="1024"
              href={"/replay-maps/" + (lower ? "nuke-lower" : map.slice(3)) + ".png"}
            />
            {players.map((p, i) => {
              const pos = marker(dots, p.steamId, time);
              return (
                <g key={p.steamId}>
                  <polyline
                    points={path(p.steamId)}
                    fill="none"
                    stroke={i % 2 ? "#ffac6a" : "#98f3ff"}
                    strokeWidth={who === p.steamId ? 7 : 4}
                    strokeDasharray="12 6"
                  />
                  {pos && (
                    <g transform={"translate(" + pos[0] + " " + pos[1] + ")"}>
                      <circle r="34" fill="#102936" stroke="#91efff" strokeWidth="4" />
                      <image href={p.image} x="-26" y="-26" height="52" width="52" />
                      <text textAnchor="middle" y="-39">
                        {p.name}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
            {dots.map(([x, y, t, k], i) =>
              actions.includes(k) && time >= t && time < t + 5 ? (
                <g key={i}>
                  <circle cx={x} cy={y} r="46" fill="#ff974980" />
                  <text x={x} y={y} textAnchor="middle">
                    {k}
                  </text>
                </g>
              ) : null,
            )}
          </svg>
          <div className="pills">
            <button
              onClick={() => {
                if (time >= 120) seek(0);
                run(!playing || time >= 120);
              }}
            >
              {playing && time < 120 ? "Pause" : "Play"}
            </button>
            <b>{time.toFixed(1)}s</b>
            <input
              aria-label="Plan time"
              type="range"
              min="0"
              max="120"
              value={time}
              onChange={(e) => {
                run(false);
                seek(+e.target.value);
              }}
            />
          </div>
        </div>
        <div>
          <input
            aria-label="Plan name"
            placeholder="Plan name"
            value={plan.title}
            maxLength={48}
            onChange={(e) => change({ title: e.target.value })}
          />
          <select
            disabled={!!dots.length}
            aria-label="Plan map"
            value={map}
            onChange={(e) => change({ map: e.target.value as Plan["map"], lower: false })}
          >
            {Object.keys(maps).map((m) => (
              <option value={m} key={m}>
                {mapLabel(m)}
              </option>
            ))}
          </select>
          {map === "de_nuke" && (
            <button disabled={!!dots.length} onClick={() => change({ lower: !lower })}>
              {lower ? "Lower" : "Upper"} ↕
            </button>
          )}
          <div className="pills">
            {[...players.map((p) => [p.steamId, p.name]), ...actions.map((a) => [a, a])].map(([id, name]) => (
              <button key={id} onClick={() => select(id)} aria-pressed={who === id}>
                {name}
              </button>
            ))}
          </div>
          <p>{dots.length}/120 points · clear to change map</p>
          <div className="pills">
            <button disabled={!dots.length} onClick={() => change({ dots: dots.slice(0, -1) })}>
              Undo
            </button>
            <button
              onClick={() => {
                change({ dots: [] });
                seek(0);
              }}
            >
              Clear
            </button>
            <button disabled={!plan.title.trim() || !dots.length} onClick={() => store([plan, ...saved])}>
              Save copy
            </button>
            <button
              onClick={async () => {
                const url =
                  location.href.split("#")[0] + "#playbook?board=" + encodeURIComponent(JSON.stringify(plan));
                share(url);
                try {
                  await navigator.clipboard.writeText(url);
                  say("Link copied");
                } catch {
                  say("Copy the link below");
                }
              }}
            >
              Share plan
            </button>
          </div>
          {link && <input aria-label="Plan link" value={link} readOnly onFocus={(e) => e.target.select()} />}
          <p role="status">{notice}</p>
          {saved.map((v, i) => (
            <div className="pills" key={i}>
              <button
                onClick={() => {
                  change(v);
                  seek(0);
                }}
              >
                {v.title} · {mapLabel(v.map)}
              </button>
              <button onClick={() => store(saved.filter((_, j) => i !== j))}>Remove copy</button>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
}
