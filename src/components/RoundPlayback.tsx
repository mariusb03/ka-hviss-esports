import { useEffect, useMemo, useState } from "react";
import type { Motion, Position, Round, UtilityKind } from "../replay/review";
import { positionsAt } from "../replay/motion";
import maps from "../replay/maps.json";
import "./RoundPlayback.css";

const utilityStyles: Record<UtilityKind, { label: string; mark: string; radius: number; hold: number }> = {
  he: { label: "HE grenade", mark: "HE", radius: 30, hold: 950 },
  flash: { label: "Flash", mark: "✦", radius: 33, hold: 800 },
  smoke: { label: "Smoke", mark: "S", radius: 29, hold: 20_000 },
  fire: { label: "Fire", mark: "F", radius: 33, hold: 7_000 },
  decoy: { label: "Decoy", mark: "D", radius: 24, hold: 15_000 },
};

function time(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function Playback({ map, motion }: { map: string; motion: Motion }) {
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showUtility, setShowUtility] = useState(true);
  const end = Math.max(motion.frames.at(-1)?.[0] ?? 0,
    motion.bomb?.result?.ms ?? motion.bomb?.ms ?? 0,
    ...motion.deaths.map(death => Math.ceil(death.seconds * 1000)),
    ...(motion.utility ?? []).map(effect => effect.ms));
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
  const utility = motion.utility?.filter(effect =>
    effect.ms <= ms && ms < (effect.end ?? effect.ms + utilityStyles[effect.kind].hold)) ?? [];
  const bomb = motion.bomb && motion.bomb.ms <= ms ? motion.bomb : undefined;
  const result = bomb?.result && bomb.result.ms <= ms ? bomb.result.kind : undefined;
  const hasUtility = Boolean(motion.utility?.length || motion.projectiles?.length);
  return (
    <div className="round-playback">
      <div className="round-playback__layout">
        <svg viewBox="0 0 1024 1024" className="round-playback__map" role="img"
          aria-label={`Player positions on ${map.replace(/^de_/, "")}`}>
          {calibration && <image href={`/replay-maps/${map.slice(3)}.png`} width="1024" height="1024" />}
          {showUtility && motion.projectiles?.map(({ kind, points }, index) => {
            const first = points[0];
            const last = points.at(-1);
            if (!first || !last || ms < first[0] || ms >= last[0] + 125) return null;
            const next = points.findIndex(([t]) => t > ms);
            const before = next > 0 ? points[next - 1] : last;
            const after = next > 0 ? points[next] : before;
            const ratio = after[0] === before[0] ? 0 : (ms - before[0]) / (after[0] - before[0]);
            const at: Position = [
              before[1] + (after[1] - before[1]) * ratio,
              before[2] + (after[2] - before[2]) * ratio,
              before[3] + (after[3] - before[3]) * ratio,
            ];
            const trail = points.filter(([t]) => t <= ms && t >= ms - 650)
              .map(([, x, y, z]) => point([x, y, z]).join(","));
            const [x, y] = point(at);
            return <g key={index} className={`round-utility round-utility--${kind}`} data-flight={kind}>
              <title>{utilityStyles[kind].label} in flight</title>
              <polyline points={[...trail, `${x},${y}`].join(" ")} />
              <circle cx={x} cy={y} r="9" />
            </g>;
          })}
          {showUtility && utility.map(effect => {
            const [x, y] = point(effect.at);
            const { label, mark, radius } = utilityStyles[effect.kind];
            return <g key={`${effect.kind}-${effect.ms}-${x}-${y}`} data-effect={effect.kind}
              className={`round-utility round-utility--${effect.kind}`} transform={`translate(${x} ${y})`}>
              <title>{label}</title>
              <circle r={effect.kind === "smoke" ? Math.max(radius, 140 / bounds.scale) : radius} />
              <text dy=".35em">{mark}</text>
            </g>;
          })}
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
          {bomb && (() => {
            const [x, y] = point(bomb.at);
            return <g className={`round-bomb${result ? " round-bomb--resolved" : ""}`} data-bomb={result ?? "planted"}
              transform={`translate(${x} ${y})`}>
              <title>{result ? `Bomb ${result}` : "Bomb planted"}</title>
              <rect x="-24" y="-20" width="48" height="40" rx="8" />
              <text dy=".35em">{bomb.site ?? "C4"}</text>
            </g>;
          })()}
        </svg>
        <div className="round-playback__kills">
          {motion.bomb && <button type="button" className="round-bomb-jump" onClick={() => {
            setPlaying(false);
            setMs(motion.bomb!.ms);
          }}>{bomb ? result ? `Bomb ${result}` : `Bomb planted${bomb.site ? " at " + bomb.site : ""}`
            : "Jump to bomb plant"} · {time(motion.bomb.ms)}</button>}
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
      {hasUtility && <div className="round-utility__legend">
        <label><input type="checkbox" checked={showUtility} onChange={event => setShowUtility(event.target.checked)} /> Utility</label>
        {Object.entries(utilityStyles).map(([kind, { label, mark }]) => (
          <span key={kind} className={`round-utility--${kind}`}><b>{mark}</b> {label}</span>
        ))}
      </div>}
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
