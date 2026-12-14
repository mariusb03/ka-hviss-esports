import type { RoundGear } from "./review";
const itemNames: Record<string, string> = {
  vest: "Kevlar",
  vesthelm: "Kevlar + helmet",
  defuser: "Defuse kit",
  smokegrenade: "Smoke",
  flashbang: "Flash",
  hegrenade: "HE",
  incgrenade: "Incendiary",
  hkp2000: "P2000",
  usp_silencer: "USP-S",
  m4a1_silencer: "M4A1-S",
  m4a1: "M4A4",
  ak47: "AK-47",
  sg556: "SG 553",
  glock: "Glock-18",
  deagle: "Desert Eagle",
  elite: "Dual Berettas",
  fiveseven: "Five-SeveN",
  mac10: "MAC-10",
};

export function gearList(items: RoundGear[]) {
  return items
    .map(({ name, count }) => `${itemNames[name] ?? name.toUpperCase()}${count > 1 ? ` ×${count}` : ""}`)
    .join(", ");
}
