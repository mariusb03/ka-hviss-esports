import { RadarViewport } from "./RadarViewport";
import { Chalk } from "./Chalk";
import { useMemo } from "react";
import type { Motion, Position } from "../../replay/review";
import { facingAt, nukeFloor } from "../../replay/motion";
import {
  utilityStyles,
  gridBounds,
  lowerRadar,
  type Floor,
  type PlaybackFrame,
  type MapBounds,
} from "../../replay/playback";

type Props = {
  vision?: boolean;
  shape?: string;
  erase?: number;
  map: string;
  calibration?: MapBounds;
  motion: Motion;
  frame: PlaybackFrame;
  solo?: boolean;
  follow: number | null;
  ms: number;
  showNames: boolean;
  showUtility: boolean;
  shownFloor: Floor | "both";
};
export default function ReplayMap({
  vision,
  map,
  calibration,
  motion,
  frame,
  follow,
  solo,
  ms,
  showNames,
  showUtility,
  shownFloor,
  shape,
  erase,
}: Props) {
  const nuke = map === "de_nuke";
  const bounds = useMemo(() => calibration ?? gridBounds(motion), [calibration, motion]);
  const lowerView = useMemo(() => (nuke ? lowerRadar(motion, bounds) : ""), [motion, nuke, bounds]);
  const { visible, trails, utility, casualties, bomb, result } = frame;
  const point = ([x, y]: Position) => [(x - bounds.posX) / bounds.scale, (bounds.posY - y) / bounds.scale];
  function renderMap(floor: Floor) {
    const onFloor = (at: Position) => !nuke || nukeFloor(at) === floor;
    const asset = nuke && floor === "lower" ? "nuke-lower" : map.slice(3);
    const floorPlayers = visible.filter(({ at, id }) => onFloor(at) && (!solo || follow == null || id === follow));
    // Reserve space for markers first. In a crowd, give the followed player priority.
    const labels = new Map<number, number>();
    const occupied = floorPlayers.map(({ at }) => {
      const [x, y] = point(at);
      return { x, y, w: 19 };
    });
    // Trim the empty vertical margins of the upper radar while retaining both spawns.
    const viewBox =
      !nuke || shownFloor === "both" ? "0 0 1024 1024" : floor === "lower" ? lowerView : "0 200 1024 630";
    const [, top, , height] = viewBox.split(" ").map(Number);
    for (const { id, at } of [...floorPlayers].sort((a, b) => Number(b.id === follow) - Number(a.id === follow))) {
      if (!showNames && id !== follow) continue;
      const [x, y] = point(at);
      const w = motion.players[id].name.length * 10 + 15;
      const offset = [-43, 43, -85, 85].find(
        (d) =>
          y + d > top + 14 &&
          y + d < top + height - 14 &&
          !occupied.some((p) => Math.abs(p.x - x) < p.w + w && Math.abs(p.y - y - d) < 34),
      );
      if (offset === undefined && id !== follow) continue;
      const dy = offset ?? (y < top + 55 ? 38 : -38);
      occupied.push({ x, y: y + dy, w });
      labels.set(id, dy + 10);
    }
    return (
      <figure className="round-map" key={floor}>
        {nuke && (
          <figcaption>
            {floor === "upper" ? "Upper · A site" : "Lower · B site"}
            <span>{floorPlayers.length} alive</span>
          </figcaption>
        )}
        <RadarViewport
          key={viewBox}
          box={viewBox}
          label={`${map.replace(/^de_/, "")} ${nuke ? floor + " floor" : "map"}`}
          floor={floor}
          drawing={!!shape}
        >
          {calibration && <image href={`/replay-maps/${asset}.png`} width="1024" height="1024" />}
          {vision &&
            floorPlayers.map(({ id, at }) => {
              const yaw = facingAt(motion, ms, id);
              if (yaw == null) return null;
              const [x, y] = point(at);
              return (
                <path
                  key={"view" + id}
                  d="M0 0L86 -86A122 122 0 0 1 86 86Z"
                  fill={motion.players[id].side === "CT" ? "#65dfff" : "#ffb261"}
                  opacity={follow === id ? 0.45 : 0.2}
                  transform={"translate(" + x + " " + y + ") rotate(" + -yaw + ")"}
                />
              );
            })}
          {floorPlayers.map(({ id, at }) => {
            const track = trails.get(id)?.filter(onFloor);
            if (!track?.length) return null;
            return (
              <polyline
                key={id}
                data-trail={id}
                className={`round-player-trail round-playback__${motion.players[id].side.toLowerCase()}${id === follow ? " round-player-trail--followed" : ""}`}
                points={[...track, at].map((position) => point(position).join(",")).join(" ")}
              />
            );
          })}
          {showUtility &&
            motion.projectiles?.map(({ kind, points }, index) => {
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
              if (!onFloor(at)) return null;
              const trail = points
                .filter(([t, x, y, z]) => t <= ms && t >= ms - 650 && onFloor([x, y, z]))
                .map(([, x, y, z]) => point([x, y, z]).join(","));
              const [x, y] = point(at);
              return (
                <g key={index} className={`round-utility round-utility--${kind}`} data-flight={kind}>
                  <title>{utilityStyles[kind].label} in flight</title>
                  <polyline points={[...trail, `${x},${y}`].join(" ")} />
                  <circle cx={x} cy={y} r="9" />
                </g>
              );
            })}
          {showUtility &&
            utility
              .filter((effect) => onFloor(effect.at))
              .map((effect) => {
                const [x, y] = point(effect.at);
                const { label, mark, radius } = utilityStyles[effect.kind];
                return (
                  <g
                    key={`${effect.kind}-${effect.ms}-${x}-${y}`}
                    data-effect={effect.kind}
                    className={`round-utility round-utility--${effect.kind}`}
                    transform={`translate(${x} ${y})`}
                  >
                    <title>{label}</title>
                    <circle
                      r={
                        effect.kind === "smoke"
                          ? Math.max(radius, 140 / bounds.scale) *
                            Math.min(1, 0.24 + Math.max(0, ms - effect.ms) / 850)
                          : radius
                      }
                    />
                    <text dy=".35em">{mark}</text>
                  </g>
                );
              })}
          {floorPlayers.map(({ id, at }) => {
            const [x, y] = point(at);
            const player = motion.players[id];
            return (
              <g
                key={id}
                data-player={id}
                className={`round-marker round-marker--${player.side.toLowerCase()}${follow === id ? " round-marker--followed" : ""}`}
                transform={`translate(${x} ${y})`}
              >
                <title>
                  {player.name} · {player.side}
                </title>
                <circle r={follow === id ? 20 : 15} />
                {motion.health
                  ?.filter(([t, p]) => p === id && t <= ms && ms - t < 750)
                  .slice(-1)
                  .map(([t, p, hp]) => {
                    const last = motion.health?.findLast(([a, b]) => a < t && p === b)?.[2];
                    return last != null && last > hp ? (
                      <text key={t} style={{ fill: "#ffab78" }} y={-50 - (ms - t) / 20}>
                        −{last - hp}
                      </text>
                    ) : null;
                  })}
                {labels.has(id) && Math.abs(labels.get(id)!) > 55 && (
                  <line
                    y1={20 * Math.sign(labels.get(id)!)}
                    y2={labels.get(id)! - 16 * Math.sign(labels.get(id)!)}
                    stroke="white"
                    opacity=".65"
                    strokeWidth="2"
                  />
                )}
                {labels.has(id) && <text y={labels.get(id)}>{player.name}</text>}
              </g>
            );
          })}
          {casualties
            .filter((death) => death.at && onFloor(death.at) && ms - death.seconds * 1000 < 3200)
            .map((death) => {
              const [x, y] = point(death.at!);
              const age = ms - death.seconds * 1000;
              return (
                <g key={`${death.victim}-${death.seconds}`} transform={`translate(${x} ${y})`}>
                  {age < 850 && (
                    <circle className="round-elimination-ring" r={18 + age / 21} opacity={1 - age / 850} />
                  )}
                  <path className="round-playback__death" d="M -13 -13 L 13 13 M 13 -13 L -13 13" />
                </g>
              );
            })}
          {bomb &&
            onFloor(bomb.at) &&
            (() => {
              const [x, y] = point(bomb.at);
              return (
                <g
                  className={`round-bomb${result ? " round-bomb--resolved" : ""}`}
                  data-bomb={result ?? "planted"}
                  transform={`translate(${x} ${y})`}
                >
                  <title>{result ? `Bomb ${result}` : "Bomb planted"}</title>
                  <rect x="-24" y="-20" width="48" height="40" rx="8" />
                  <text dy=".35em">{bomb.site ?? "C4"}</text>
                </g>
              );
            })()}
          <Chalk key={erase} shape={shape ?? ""} />
        </RadarViewport>
      </figure>
    );
  }

  return (
    <>
      {(!nuke || shownFloor === "both" || shownFloor === "upper") && renderMap("upper")}
      {nuke && (shownFloor === "both" || shownFloor === "lower") && renderMap("lower")}
      {!calibration && <p>Showing positions on a coordinate grid for this map.</p>}
    </>
  );
}
