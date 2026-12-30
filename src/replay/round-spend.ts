import type { RoundEconomy } from "./review.ts";
export function roundSpend(economy: RoundEconomy) {
  const spend = (side: "CT" | "T") => {
    const rows = economy.players.filter((p) => p.side === side);
    return rows.length && rows.every((p) => Number.isFinite(p.spent))
      ? rows.reduce((sum, p) => sum + (p.spent ?? 0), 0)
      : undefined;
  };
  return { CT: spend("CT"), T: spend("T") };
}
