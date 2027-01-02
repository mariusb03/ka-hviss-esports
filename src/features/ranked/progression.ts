import type { seasons } from "./ladder.ts";
type Season = ReturnType<typeof seasons>[number];
export const placements = 5;
export function skill(board: Season["board"], minimum = placements) {
  return board
    .map(({ player, steps }) => {
      let games = 0,
        sum = 0;
      for (const { game, result } of steps) {
        const rating = game.stats.find((p) => p.steam64_id === player.steamId)?.leetify_rating;
        if (typeof rating !== "number" || !Number.isFinite(rating)) continue;
        games++;
        sum += 35 * Math.max(-1, Math.min(1, rating * 10)) + (result === "W" ? 15 : result === "L" ? -15 : 0);
      }
      return { player, games, score: games >= minimum ? Math.round(50 + sum / (games + 5)) : null };
    })
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
}
export function career(all: Season[], id: string) {
  let earned = 0,
    peak = -1,
    rp = 0;
  const history = all
    .flatMap(({ month, board }) => {
      const row = board.find((r) => r.player.steamId === id);
      if (!row?.steps.length) return [];
      let last = 0;
      for (const { points, tier } of row.steps) {
        earned += Math.max(0, points - last);
        last = points;
        if (tier > peak || (tier === peak && points > rp)) {
          peak = tier;
          rp = points;
        }
      }
      return [{ month, rank: row.rank, tier: row.tier, points: row.points }];
    })
    .reverse();
  return { earned, peak, rp, history };
}
