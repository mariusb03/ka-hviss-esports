// Newest first, before applying player, mode or result filters.
export function groupSessions<T>(games: readonly T[], finish: (game: T) => string) {
  const groups: T[][] = [];
  let previous = NaN;
  for (const game of games) {
    const time = Date.parse(finish(game)),
      gap = previous - time;
    if (!(gap >= 0 && gap <= 120 * 60000)) groups.push([]);
    groups[groups.length - 1].push(game);
    previous = time;
  }
  return groups;
}
export const sessionLink = (id: string) => "#hub?tab=sessions&match=" + encodeURIComponent(id);
