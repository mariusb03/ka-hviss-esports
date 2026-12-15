import { players } from "../../data/players.ts";
import { estimate } from "../../data/career.ts";
import { nukeFloor } from "../../replay/motion.ts";
import { frameAt, type Floor, type MapBounds, type PlaybackFrame } from "../../replay/playback.ts";
import { normalizeDemoName, type Motion, type Position, type RoundEconomy } from "../../replay/review.ts";

export type FloorMode = Floor | "both" | "follow";

export function resolveFollow(players: Motion["players"], name?: string) {
  const matches = players.flatMap((player, index) => (normalizeDemoName(player.name) === name ? [index] : []));
  return matches.length === 1 ? matches[0] : null;
}

export function followedPlayerName(players: Motion["players"], id: number | null) {
  if (id === null) return undefined;
  const name = normalizeDemoName(players[id].name);
  return name && resolveFollow(players, name) !== null ? name : undefined;
}

export function effectiveFollow(motion: Motion, ms: number, director: boolean, manual: number | null) {
  if (!director) return manual;
  const focus = motion.deaths.find((death) => death.seconds * 1000 > ms - 650 && death.seconds * 1000 < ms + 3300);
  return focus?.attacker ?? focus?.victim ?? null;
}

export function effectiveFloor(
  nuke: boolean,
  director: boolean,
  follow: number | null,
  mode: FloorMode,
  position?: Position,
) {
  return (director && nuke && follow != null) || mode === "follow"
    ? position
      ? nukeFloor(position)
      : "upper"
    : mode;
}

export function timelineNeighbors<T extends { ms: number }>(timeline: T[], ms: number) {
  return {
    previousEvent: timeline.findLast((event) => event.ms < ms),
    nextEvent: timeline.find((event) => event.ms > ms),
  };
}

export function aliveSides(motion: Motion, visible: PlaybackFrame["visible"]) {
  const ct = visible.filter(({ id }) => motion.players[id].side === "CT").length;
  return { ct, t: visible.length - ct };
}

export function loadoutGap(gear: RoundEconomy["players"] | undefined) {
  return gear?.length === 10 && gear.every((p) => p.loadout != null)
    ? gear.reduce((n, p) => n + (p.side === "CT" ? 1 : -1) * Math.min(6, p.loadout!.length), 0) / 5
    : 0;
}

export function mapSnapshot(
  motion: Motion,
  visible: PlaybackFrame["visible"],
  calibration: MapBounds | undefined,
  nuke: boolean,
  floor: Floor | "both",
) {
  return visible.flatMap(({ id, at }) => {
    const player = players.find((p) => normalizeDemoName(p.name) === normalizeDemoName(motion.players[id].name));
    if (!player || !calibration || (nuke && nukeFloor(at) !== (floor === "lower" ? "lower" : "upper"))) return [];
    const x = Math.round((at[0] - calibration.posX) / calibration.scale);
    const y = Math.round((calibration.posY - at[1]) / calibration.scale);
    return x >= 0 && x <= 1024 && y >= 0 && y <= 1024 ? [[x, y, 0, player.steamId]] : [];
  });
}

export function roundPressure(motion: Motion, end: number, gap: number) {
  const moments = [
    0,
    ...motion.deaths.map((d) => d.seconds * 1000),
    ...(motion.bomb ? [motion.bomb.ms] : []),
    end,
  ].sort((a, b) => a - b);
  return moments.map((time) => {
    const { visible, bomb } = frameAt(motion, time, null, false);
    const { ct, t } = aliveSides(motion, visible);
    return { t: time, y: 100 - (estimate(ct, t, !!bomb, gap) ?? 50) };
  });
}
