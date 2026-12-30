import type { roundOdds } from "./probability.ts";
import type { ReviewMoment } from "../../replay/round-insights.ts";

export type StorySelection = {
  impact?: string;
  event?: number;
  round: number;
  kind?: ReviewMoment["kind"] | "film";
};
export function chapterMoment(moments: ReviewMoment[], round: number, kind?: StorySelection["kind"]) {
  return moments.find((m) => m.round === round && (!kind || m.kind === kind));
}
type Point = NonNullable<ReturnType<typeof roundOdds>>[number];
export function chapters(points: Point[], moments: ReviewMoment[], clips: Set<number>) {
  const choices: (StorySelection & { title: string })[] = [];
  function add(title: string, round?: number, kind?: StorySelection["kind"]) {
    if (round) choices.push({ title, round, kind });
  }
  const swings = [...points].sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  add("Biggest swing", swings[0]?.round);
  const opposite = swings.find((p) => p.won !== swings[0].won);
  if (opposite) add(opposite.won ? "Best gain" : "Biggest drop", opposite.round);
  let deficit = 0,
    recovered = 0,
    level: number | undefined;
  let run = 0,
    longest = 0,
    end: number | undefined;
  for (const p of points) {
    deficit = Math.max(deficit, p.b - p.a);
    if (p.a === p.b) {
      if (deficit > recovered) {
        recovered = deficit;
        level = p.round;
      }
      deficit = 0;
    }
    run = p.won ? run + 1 : 0;
    if (run > longest) {
      longest = run;
      end = p.round;
    }
  }
  if (recovered >= 3) add("Back from −" + recovered, level);
  for (const kind of ["clutch", "low-buy"] as const) {
    const event = moments.find((m) => m.kind === kind);
    if (event) add(kind === "clutch" ? "Clutch" : "Low-buy upset", event.round, kind);
  }
  if (longest >= 3) add(longest + " straight", end);
  add("On film", swings.find((p) => clips.has(p.round))?.round, "film");
  return choices;
}
export function roundHeadline(p: Point, points: Point[]) {
  let first = p.round - 1;
  while (first > 0 && points[first - 1].won === p.won) first--;
  const streak = p.round - first;
  if (p.finished) return p.won ? "Match secured" : "Match lost";
  if (p.a === p.b) return p.a === 12 ? "Level at regulation" : p.a > 12 ? "Overtime level" : "All square";
  if (streak >= 3) return streak + (p.won ? " wins in a row" : " losses in a row");
  if (Math.abs(p.a - p.b) === 1) return p.a > p.b ? "Nupix ahead by one" : "Opponents ahead by one";
  return p.won ? "Round won" : "Round lost";
}
