import { premierSeasonForMatch } from "./leaderboard-periods.ts";

export function recapPeriods<T extends Parameters<typeof premierSeasonForMatch>[0]>(games: readonly T[]) {
  const groups = new Map<string, T[]>();
  let previous = Infinity,
    session = "";
  for (const game of games
    .filter((g) => Number.isFinite(Date.parse(g.finishedAt)))
    .slice()
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))) {
    const time = Date.parse(game.finishedAt);
    const date = new Date(time).toISOString();
    if (previous - time > 90 * 60000) session = "Session ending " + date.slice(0, 16).replace("T", " ");
    previous = time;
    const season = premierSeasonForMatch(game);
    for (const key of [date.slice(0, 7), date.slice(0, 4), session, ...(season ? ["Premier S" + season] : [])]) {
      const bucket = groups.get(key);
      if (bucket) bucket.push(game);
      else groups.set(key, [game]);
    }
  }
  return groups;
}
