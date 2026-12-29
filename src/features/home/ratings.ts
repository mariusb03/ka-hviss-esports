import type { RosterRating } from "../../data/premier";
import { players } from "../../data/players.ts";

const bands = ["gray", "light-blue", "blue", "purple", "fuchsia", "red", "gold"];
export const tier = (value: number) => bands[Math.min(6, Math.floor(value / 5000))];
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
