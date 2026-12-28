export { RecapButton } from "./Film";
export { SquadGoals } from "./SquadGoals";
export function equippedBadge(id: string) {
  try {
    return localStorage.getItem("nupix:pin:" + id);
  } catch {
    return null;
  }
}
