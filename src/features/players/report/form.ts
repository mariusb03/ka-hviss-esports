import type { PlayerReport } from "../../../../server/application/playerService";

export type Games = PlayerReport["detailedMatches"];
export const metrics = {
  dpr: "ADR",
  total_kills: "Kills",
  trade_kills_succeed: "Trade kills",
  flash_assist: "Flash assists",
};
export type Metric = keyof typeof metrics;
export function comparison(games: Games, index: number, key: Metric) {
  const game = games[index];
  const value = game.stats[key];
  if (value == null || !Number.isFinite(value)) return;
  const prior = games
    .slice(index + 1)
    .filter((g) => Date.parse(g.finished_at) < Date.parse(game.finished_at))
    .slice(0, 5)
    .flatMap((g) => g.stats[key] ?? [])
    .filter(Number.isFinite);
  if (prior.length < 3) return;
  const mean = prior.reduce((sum, n) => sum + n, 0) / prior.length;
  return {
    mean,
    count: prior.length,
    delta: Number((value - mean).toFixed(1)),
    beaten: prior.filter((n) => value > n).length,
  };
}

// Stop at missing results rather than stitching a streak across them.
export function resultStory(games: Games, index: number) {
  const { result, playerScore, opponentScore, stats } = games[index];
  if (result === "UNKNOWN" || playerScore === null || opponentScore === null) return;
  if (result === "DRAW") return "Level at the finish";
  const gap = Math.abs(playerScore - opponentScore);
  let run = 1;
  while (games[index + run]?.result === result) run++;
  if (result === "WIN" && run >= 2) return run + " wins in a row";
  if (result === "WIN" && games[index + 1]?.result === "LOSS") return "Back to winning ways";
  if (
    result === "LOSS" &&
    Number.isFinite(stats.total_kills) &&
    Number.isFinite(stats.total_deaths) &&
    stats.total_kills > stats.total_deaths
  )
    return "Positive K/D in defeat";
  return (result === "WIN" ? "Won" : "Lost") + " by " + gap + (gap === 1 ? " round" : " rounds");
}
