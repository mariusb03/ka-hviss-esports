import type { ArchivedStatMatch as Game } from "../../../data/match-stat-history.ts";
import { players } from "../../../data/players.ts";
import { row, ids } from "../../../data/hub.ts";

export const events = { leetify_rating: "Leetify", total_kills: "Kills", dpr: "ADR" };
export type EventStat = keyof typeof events;
export function careerGames(games: Game[], id: string) {
  return games
    .filter((g) => row(g, id) && Number.isFinite(Date.parse(g.finishedAt)))
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
}

export function personalBest(games: Game[], id: string, key: EventStat) {
  let best: { value: number; game: Game } | undefined;
  for (const game of games) {
    const value = row(game, id)?.[key];
    if (value != null && Number.isFinite(value) && (!best || value > best.value)) best = { value, game };
  }
  return best;
}

// Only compare games where both players were on the same side and both have the selected stat.
export function rivalries(games: Game[], id: string, key: EventStat) {
  return players
    .filter((p) => p.steamId !== id)
    .map((rival) => {
      const rounds = games
        .flatMap((game) => {
          const left = row(game, id),
            right = row(game, rival.steamId);
          if (
            !left ||
            !right ||
            !Number.isInteger(left.initial_team_number) ||
            left.initial_team_number <= 0 ||
            left.initial_team_number !== right.initial_team_number
          )
            return [];
          const a = left[key],
            b = right[key];
          if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) return [];
          return [{ game, a, b, lead: Math.sign(a - b) }];
        })
        .slice(0, 10);
      const ahead = rounds.filter((g) => g.lead > 0).length;
      const behind = rounds.filter((g) => g.lead < 0).length;
      return { rival, rounds, ahead, behind, ties: rounds.length - ahead - behind };
    })
    .sort(
      (a, b) => b.rounds.length - a.rounds.length || Math.abs(a.ahead - a.behind) - Math.abs(b.ahead - b.behind),
    );
}

export function archiveLink(game: Game, ready: (id: string) => unknown) {
  const local = ids(game).find(ready);
  return local
    ? { href: "#review-" + local, label: "Review match" }
    : {
        href: "https://leetify.com/app/match-details/" + encodeURIComponent(game.id) + "/overview",
        label: "Leetify",
      };
}
