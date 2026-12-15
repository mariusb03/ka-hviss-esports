import { lookupReplayRow } from "../../data/extra-match-stats.ts";
import { ids, members } from "../../data/hub.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import { settle, target } from "../../data/picks.ts";
import { players } from "../../data/players.ts";
import { normalizeDemoName, type ReplayPlayerStats, type Review } from "../../replay/review.ts";
import type { RoomEntry } from "./room-api.ts";

export type TeamKillEvidence = Readonly<Record<string, readonly ReplayPlayerStats[] | undefined>>;

export function openingKill(game: Game, review?: Pick<Review, "rounds">) {
  const roster = members(game);
  for (const round of review?.rounds ?? []) {
    for (const duel of round.duels) {
      const player = roster.find((row) => normalizeDemoName(row.name) === normalizeDemoName(duel.attacker.name));
      if (player) return player.steam64_id;
    }
  }
}

export function predictionYears(entries: RoomEntry[], day: string) {
  return [...new Set([day, ...entries.map((entry) => entry.created)].map((date) => date.slice(0, 4)))];
}

export function predictionLeague(
  entries: RoomEntry[],
  games: Game[],
  year: string,
  first: Readonly<Record<string, string | undefined>>,
  damage: TeamKillEvidence,
) {
  const picks = entries
    .filter((entry) => entry.kind === "pick" && entry.created.startsWith(year))
    .flatMap((entry) => {
      try {
        const answers: unknown = JSON.parse(entry.body);
        if (
          !Array.isArray(answers) ||
          answers.length !== 6 ||
          !answers.every((value) => typeof value === "string")
        ) {
          return [];
        }
        const game = target(games, entry.created);
        let score: (boolean | undefined)[] = [];
        if (game) {
          const key = ids(game).find((id) => damage[id]);
          const rows = members(game).map((member) => (key ? lookupReplayRow(member, damage[key]) : undefined));
          const teamKill = rows.some((row) => row?.teamKills)
            ? true
            : rows.length && rows.every(Boolean)
              ? false
              : undefined;
          score = settle(game, answers, first[game.id], teamKill);
        }
        return [{ ...entry, answers, score, game }];
      } catch {
        return [];
      }
    });
  const table = players
    .map((player) => {
      const results = picks
        .filter((pick) => pick.owner === player.steamId)
        .flatMap((pick) => pick.score)
        .filter((result) => result != null);
      return { player, points: results.filter(Boolean).length, scored: results.length };
    })
    .filter((standing) => standing.scored)
    .sort((a, b) => b.points - a.points);
  return { picks, table };
}
