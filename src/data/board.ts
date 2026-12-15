import maps from "../replay/maps.json" with { type: "json" };
import { players } from "./players.ts";
export const actions = ["Smoke", "Flash", "Fire", "HE"];
export type Dot = [number, number, number, string];
export type Plan = { title: string; map: keyof typeof maps; lower: boolean; dots: Dot[] };
export function validPlan(value: unknown): value is Plan {
  if (!value || typeof value !== "object") return false;
  const v = value as Plan;
  return (
    typeof v.title === "string" &&
    v.title.length <= 48 &&
    typeof v.map === "string" &&
    Object.hasOwn(maps, v.map) &&
    (!v.lower || v.map === "de_nuke") &&
    typeof v.lower === "boolean" &&
    Array.isArray(v.dots) &&
    v.dots.length <= 120 &&
    v.dots.every(
      (d) =>
        Array.isArray(d) &&
        d.length === 4 &&
        d
          .slice(0, 3)
          .every(
            (n, i) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= (i === 2 ? 120 : 1024),
          ) &&
        (actions.includes(d[3]) || players.some((p) => p.steamId === d[3])),
    )
  );
}
export function marker(dots: Dot[], id: string, time: number) {
  const path = dots.filter((d) => d[3] === id).sort((a, b) => a[2] - b[2]);
  const a = path.findLast((d) => d[2] <= time),
    b = path.find((d) => d[2] > time);
  if (!a || !b) return a;
  const t = (time - a[2]) / (b[2] - a[2]);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, time, id] as Dot;
}
