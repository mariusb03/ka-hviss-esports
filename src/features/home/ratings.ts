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
