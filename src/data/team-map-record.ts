import type { ArchivedStatMatch } from "./match-stat-history.ts";

export type TeamMapRecord = {
  map: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  difference: number;
};

export function buildTeamMapRecord(matches: readonly ArchivedStatMatch[]) {
  const maps = new Map<string, TeamMapRecord>();
  for (const { map, teamScore } of matches) {
    if (!map || !teamScore) continue;
    const entry = maps.get(map) ?? { map, played: 0, wins: 0, draws: 0, losses: 0, difference: 0 };
    const difference = teamScore[0] - teamScore[1];
    entry.played++;
    entry.difference += difference;
    if (difference > 0) entry.wins++;
    else if (difference < 0) entry.losses++;
    else entry.draws++;
    maps.set(map, entry);
  }
  return [...maps.values()];
}
