import { useEffect, useMemo, useState } from "react";
import type { Motion, Position, Round } from "../replay/review";
import { positionsAt } from "../replay/motion";
import maps from "../replay/maps.json";
import "./RoundPlayback.css";

function time(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function Playback({ map, motion }: { map: string; motion: Motion }) {
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const end = Math.max(motion.frames.at(-1)?.[0] ?? 0,
    ...motion.deaths.map(death => Math.ceil(death.seconds * 1000)));
  const active = playing && ms < end;
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let previous = performance.now();
    function advance(now: number) {
      const change = (now - previous) * speed;
      previous = now;
      setMs(value => Math.min(end, value + change));
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [active, end, speed]);

  const calibration = maps[map as keyof typeof maps];
  const bounds = useMemo(() => {
    if (calibration) return calibration;
    let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
    for (const [, ...positions] of motion.frames) for (const [, x, y] of positions) {
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = Math.min(bottom, y);
      top = Math.max(top, y);
    }
    if (!Number.isFinite(left)) return { posX: -1, posY: 1, scale: 1 };
    const size = Math.max(right - left, top - bottom, 1) * 1.14;
    return { posX: (left + right - size) / 2, posY: (bottom + top + size) / 2, scale: size / 1024 };
  }, [calibration, motion]);
  const point = ([x, y]: Position) => [(x - bounds.posX) / bounds.scale, (bounds.posY - y) / bounds.scale];
  const casualties = motion.deaths.filter(death => death.seconds * 1000 <= ms);
  const visible = positionsAt(motion, ms);
  return (
    <div className="round-playback">
      <div className="round-playback__layout">
        <svg viewBox="0 0 1024 1024" className="round-playback__map" role="img"
          aria-label={`Player positions on ${map.replace(/^de_/, "")}`}>
          {calibration && <image href={`/replay-maps/${map.slice(3)}.png`} width="1024" height="1024" />}
          {visible.map(({ id, at }) => {
            const [x, y] = point(at);
            const player = motion.players[id];
            const lower = map === "de_nuke" && at[2] < -495;
            return <g key={id} data-player={id} className={`round-marker round-marker--${player.side.toLowerCase()}`}
              transform={`translate(${x} ${y})`}>
              <circle r="15" strokeDasharray={lower ? "8 5" : undefined} />
              <text y="-24">{player.name}</text>
            </g>;
          })}
          {casualties.filter(death => death.at && ms - death.seconds * 1000 < 3200).map(death => {
            const [x, y] = point(death.at!);
            return <path key={`${death.victim}-${death.seconds}`} className="round-playback__death"
              transform={`translate(${x} ${y})`} d="M -13 -13 L 13 13 M 13 -13 L -13 13" />;
          })}
        </svg>
        <div className="round-playback__kills">
          <h4>Kill feed</h4>
          <p><span className="round-playback__ct">● CT</span> <span className="round-playback__t">● T</span></p>
          {map === "de_nuke" && <p>Dashed markers are downstairs. The map artwork shows the upper floor.</p>}
          {!calibration && <p>Showing positions on a coordinate grid for this map.</p>}
          {casualties.length > 0 ? <ol>
            {casualties.slice(-6).reverse().map(death => {
              const victim = motion.players[death.victim];
              const attacker = death.attacker === undefined ? undefined : motion.players[death.attacker];
              const detail = attacker && death.attacker !== death.victim
                ? `${attacker.name} → ${victim.name}` : `${victim.name} died`;
              return <li key={`${death.victim}-${death.seconds}`}>
                <button type="button" onClick={() => { setPlaying(false); setMs(Math.ceil(death.seconds * 1000)); }}>
                  <span>{time(death.seconds * 1000)} · {death.weapon || "world"}</span>
                  <strong>{detail}</strong>
                </button>
              </li>;
            })}
          </ol> : <p>No kills yet</p>}
        </div>
      </div>
      <div className="round-playback__controls">
        <button type="button" onClick={() => {
          if (ms >= end) setMs(0);
          setPlaying(!active);
        }}>{active ? "Pause" : ms >= end ? "Replay" : "Play"}</button>
        <span>{time(ms)} / {time(end)}</span>
        <input type="range" aria-label="Replay time" min="0" max={end} step="any" value={ms}
          onChange={event => { setPlaying(false); setMs(event.target.valueAsNumber); }} />
        <label>Speed <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
          <option value={0.5}>0.5×</option><option value={1}>1×</option><option value={2}>2×</option>
        </select></label>
      </div>
      {calibration && <small>Minimaps by <a href="https://setpos.gg">setpos.gg</a></small>}
    </div>
  );
}

export default function RoundPlayback({ map, round, reportId, version }: {
  map: string; round: Round; reportId?: string; version?: number;
}) {
  const [motion, setMotion] = useState<Motion>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!reportId || !round.hasMotion) return;
    const controller = new AbortController();
    fetch(`/replay-data/${reportId}/v${version}/${round.number}.json`, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error("Round movement unavailable");
        return response.json() as Promise<Motion>;
      })
      .then(setMotion).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [reportId, round, version]);
  const data = round.motion ?? motion;
  if (data?.frames.some(frame => frame.length > 1)) return <Playback map={map} motion={data} />;
  return <p role="status">{error ? "Couldn’t load 2D playback. Refresh the page to retry."
    : round.hasMotion && !motion ? "Loading 2D playback…" : "2D playback is unavailable for this round."}</p>;
}
