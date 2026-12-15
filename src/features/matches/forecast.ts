import type { ArchivedStatMatch } from "../../data/match-stat-history.ts";

// Prior to the result, with a one-day embargo to avoid overlapping matches.
export function forecast(
  history: ArchivedStatMatch[],
  match: { id: string; finished_at: string; data_source: string; map_name?: string | null },
) {
  const cutoff = Date.parse(match.finished_at) - 86400000;
  const recent = history
    .filter(
      (g) =>
        g.id !== match.id &&
        !g.previousIds?.includes(match.id) &&
        g.mode === match.data_source &&
        g.teamScore &&
        g.teamScore[0] !== g.teamScore[1] &&
        Date.parse(g.finishedAt) < cutoff,
    )
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
    .slice(0, 40);
  if (recent.length < 5) return null;
  let wins = 0,
    same = 0;
  for (const game of recent) {
    const bonus = Number(!!match.map_name && game.map === match.map_name);
    same += bonus;
    if (game.teamScore![0] > game.teamScore![1]) wins += 1 + bonus;
  }
  return { win: Math.round((100 * (wins + 4)) / (recent.length + same + 8)), sample: recent.length, same };
}
