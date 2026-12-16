import type { ArchivedStatMatch } from "../data/match-stat-history.ts";

type ResultRow = Pick<ArchivedStatMatch, "id" | "previousIds" | "teamScore">;

// Raw recording manifests use provider order. Only the archive establishes
// the roster side. Never guess from the larger score or from the clip owner.
export function verifiedScores(matches: readonly ResultRow[]) {
  const scores = new Map<string, string | undefined>();
  for (const { id, previousIds, teamScore } of matches) {
    if (teamScore?.length !== 2 || !teamScore.every((n) => Number.isSafeInteger(n) && n >= 0)) continue;
    const score = teamScore.join("–");
    for (const key of [id, ...(previousIds ?? [])]) {
      scores.set(key, scores.has(key) && scores.get(key) !== score ? undefined : score);
    }
  }
  return Object.fromEntries(scores);
}

export function scoreLabel(score?: string) {
  if (!score || !/^\d+–\d+$/.test(score)) return "";
  const [own, opponent] = score.split("–").map(Number);
  return (own > opponent ? "Win" : own < opponent ? "Loss" : "Draw") + " " + score;
}
