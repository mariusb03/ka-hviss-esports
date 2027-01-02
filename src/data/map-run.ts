import { ids, members } from "./hub.ts";
import type { ArchivedStatMatch as Game } from "./match-stat-history.ts";
function margin(g: Game, id: string) {
  const score = g.teamScore,
    squad = members(g),
    side = squad.find((p) => p.steam64_id === id)?.initial_team_number;
  if (
    !score ||
    score.length !== 2 ||
    !score.every((n) => Number.isSafeInteger(n) && n >= 0) ||
    score[0] + score[1] === 0 ||
    (side !== 2 && side !== 3) ||
    squad.some((p) => p.initial_team_number !== side) ||
    new Set(squad.map((p) => p.steam64_id)).size !== squad.length
  )
    return;
  return score[0] - score[1];
}
export function mapRun(games: Game[], game: Game, id: string) {
  const now = margin(game, id),
    end = Date.parse(game.finishedAt);
  if (now === undefined || !game.map || !game.mode || !Number.isFinite(end)) return;
  const seen = new Set(ids(game)),
    keys = new Set([game.key]);
  const past = games
    .filter((g) => g.mode === game.mode && g.map === game.map && Date.parse(g.finishedAt) < end)
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
    .flatMap((g) => {
      const value = margin(g, id);
      if (value === undefined || keys.has(g.key) || ids(g).some((k) => seen.has(k))) return [];
      keys.add(g.key);
      ids(g).forEach((k) => seen.add(k));
      return [{ g, value }];
    })
    .slice(0, 5);
  if (!past.length) return;
  const values = [now, ...past.map((p) => p.value)];
  const wins = values.filter((v) => v > 0).length;
  const label =
    now > 0 && past[0].value < 0
      ? "Back to winning"
      : now > 0 && wins === values.length
        ? wins + " straight wins"
        : now < 0 && past[0].value > 0
          ? "Loss after a win"
          : "Map form";
  return { label, previous: past[0].g, values: values.reverse().map((v) => (v > 0 ? "W" : v < 0 ? "L" : "D")) };
}
