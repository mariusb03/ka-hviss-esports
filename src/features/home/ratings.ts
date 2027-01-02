import type { RosterRating } from "../../data/premier";
import { players } from "../../data/players.ts";

export { tier } from "../../data/premier-tier.ts";
export const ratingText = (value: number) => Math.round(value).toLocaleString("en-US");
export function ratingSummary(data: RosterRating[] = []) {
  const rated = players
    .flatMap((p) => {
      const value = data.find((row) => row.steamId === p.steamId)?.currentRating;
      return typeof value === "number" && Number.isFinite(value) && value > 0 ? [{ ...p, value }] : [];
    })
    .sort((a, b) => b.value - a.value);
  if (!rated.length) return;
  const best = rated[0].value,
    lowest = rated[rated.length - 1].value;
  const average = rated.reduce((sum, p) => sum + p.value, 0) / rated.length;
  return { rated, best, lowest, average, spread: best - lowest };
}

// A delta over ten games needs eleven recorded endpoints.
export function premierTrend(player?: RosterRating) {
  const history = player?.history;
  if (!Array.isArray(history) || !player?.currentRating) return;
  const values = history.slice(-11).map((point) => point?.rating);
  if (
    values.length < 2 ||
    values.at(-1) !== player.currentRating ||
    values.some((n) => !Number.isFinite(n) || n <= 0)
  )
    return;
  return { values, games: values.length - 1, change: player.currentRating - values[0] };
}
