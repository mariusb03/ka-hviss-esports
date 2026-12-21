import type { RatingPlayer, RatingPoint } from "./premier.ts";
import { premierChanges } from "./shared-matches.ts";
import { players as roster } from "./players.ts";
export type Period = "7D" | "30D" | "ALL";

export type TooltipPoint = {
  playerName: string;
  steamId: string;
  color: string;

  point: RatingPoint;

  x: number;
  y: number;

  change: number | null;
};

type ChartPoint = RatingPoint & {
  x: number;
  y: number;
  change: number | null;
};

export type ChartSeries = {
  player: RatingPlayer;
  color: string;
  points: ChartPoint[];
  path: string;
};

const LINE_COLORS = [
  "var(--accent)",
  "#89dba9",
  "#f690a1",
  "var(--color-warning)",
  "#c5adf7",
  "#f79d70",
  "#81aafa",
];

export const HOVER_DISTANCE = 26;

export function visibleRatings(players: RatingPlayer[], period: Period, selected: string, now = Date.now()) {
  const cutoff = period === "ALL" ? -Infinity : now - (period === "7D" ? 7 : 30) * 86400000;
  return players
    .filter((player) => selected === "ALL" || selected === player.steamId)
    .map((player) => ({ ...player, history: player.history.filter((point) => Date.parse(point.date) >= cutoff) }))
    .filter((player) => player.history.length);
}

function ticks(start: number, end: number, count: number) {
  if (start === end) return [start];
  return Array.from({ length: count }, (_, index) => start + ((end - start) * index) / (count - 1));
}

function seriesColor(id: string, comparison?: RatingPlayer[]) {
  const index = comparison?.findIndex((player) => player.steamId === id) ?? -1;
  if (index >= 0) return "var(--comparison-player-" + (index + 1) + ")";
  const playerIndex = roster.findIndex((player) => player.steamId === id);
  return LINE_COLORS[Math.max(0, playerIndex) % LINE_COLORS.length];
}

export function ratingGraph(
  data: RatingPlayer[],
  visiblePlayers: RatingPlayer[],
  width: number,
  comparing: boolean,
) {
  const compact = width < 550;
  const height = compact ? 280 : 440;
  const paddingLeft = compact ? 56 : 72;
  const paddingRight = compact ? 14 : 158;
  const paddingTop = 30;
  const paddingBottom = 52;
  const points = visiblePlayers.flatMap((player) => player.history);
  if (!points.length) return null;
  const timestamps = points.map((point) => Date.parse(point.date));
  const minTime = Math.min(...timestamps);
  const maxTime = Math.max(...timestamps);
  const ratings = points.map((point) => point.rating);
  const rawMin = Math.min(...ratings);
  const rawMax = Math.max(...ratings);
  const padding = Math.max((rawMax - rawMin) * 0.15, 500);
  const minRating = Math.floor((rawMin - padding) / 500) * 500;
  const maxRating = Math.ceil((rawMax + padding) / 500) * 500;
  const getX = (timestamp: number) =>
    minTime === maxTime
      ? compact
        ? width / 2
        : (width - paddingRight + paddingLeft) / 2
      : paddingLeft + ((timestamp - minTime) / (maxTime - minTime)) * (width - paddingLeft - paddingRight);
  const getY = (rating: number) =>
    paddingTop + ((maxRating - rating) / (maxRating - minRating)) * (height - paddingTop - paddingBottom);
  const yTicks = ticks(maxRating, minRating, 5);
  const xTicks = ticks(minTime, maxTime, compact ? 3 : 4);
  const chartSeries: ChartSeries[] = visiblePlayers.map((player) => {
    const color = seriesColor(player.steamId, comparing ? data : undefined);
    // The first visible match may have a predecessor outside the selected period.
    const changes = premierChanges(data.find((row) => row.steamId === player.steamId)?.history ?? []);
    const points = player.history.map((point) => ({
      ...point,
      x: getX(Date.parse(point.date)),
      y: getY(point.rating),
      change: changes.get(point.id) ?? null,
    }));
    const path = points.map((point, i) => (i === 0 ? "M " : "L ") + point.x + " " + point.y).join(" ");
    return { player, color, points, path };
  });
  const interactionPoints: TooltipPoint[] = chartSeries.flatMap(({ player, color, points }) =>
    points.map((point) => ({
      playerName: player.name,
      steamId: player.steamId,
      color,
      point,
      x: point.x,
      y: point.y,
      change: point.change,
    })),
  );
  return {
    chartSeries,
    interactionPoints,
    xTicks,
    yTicks,
    getX,
    getY,
    width,
    height,
    paddingLeft,
    paddingRight,
    paddingTop,
    paddingBottom,
  };
}
export type RatingGraph = NonNullable<ReturnType<typeof ratingGraph>>;

export function nearestPoint(points: TooltipPoint[], x: number, y: number) {
  let nearest: TooltipPoint | null = null;
  let distance = Infinity;
  for (const point of points) {
    const d = Math.hypot(point.x - x, point.y - y);
    if (d < distance) {
      nearest = point;
      distance = d;
    }
  }
  return distance > HOVER_DISTANCE ? null : nearest;
}

export function endpointLabels(series: ChartSeries[], top: number, bottom: number) {
  const sorted = series
    .flatMap(({ player, points, color }) => {
      const end = points.at(-1);
      return end ? [{ player, end, color }] : [];
    })
    .sort((a, b) => a.end.y - b.end.y);
  const gap = Math.min(24, (bottom - top) / Math.max(1, sorted.length - 1));
  let last = top - gap;
  return sorted.map((entry, i) => {
    const y = Math.min(bottom - (sorted.length - 1 - i) * gap, Math.max(entry.end.y, last + gap));
    last = y;
    return { ...entry, y };
  });
}
