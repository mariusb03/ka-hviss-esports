import { players } from "../../data/players.ts";
import { matchTeams, type TeamMatch } from "../../data/team-match.ts";

export const defaultMatchFilters = { query: "", badge: "", map: "", roster: "", outcome: "", replaysOnly: false };
export type MatchFilters = typeof defaultMatchFilters;

export function browseMatches(
  matches: TeamMatch[],
  filters: MatchFilters,
  hasReplay: (id: string) => boolean,
  badges: ReadonlyMap<string, string[]> = new Map(),
) {
  const { map, roster, outcome, replaysOnly } = filters;
  const query = filters.query.trim().toLowerCase();
  const filtered = Boolean(query || filters.badge || map || roster || outcome || replaysOnly);
  const availableMaps = [
    ...new Set(
      matches
        .map((match) => match.map_name)
        .filter(Boolean)
        .concat(map ? [map] : []),
    ),
  ].sort();
  const availablePlayers = players.filter(
    (player) =>
      player.steamId === roster ||
      matches.some((match) => match.stats.some((stats) => stats.steam64_id === player.steamId)),
  );
  const candidates = matches.filter(
    (match) =>
      (!filters.badge || badges.get(match.id)?.includes(filters.badge)) &&
      (!query ||
        [
          match.map_name,
          ...match.stats.map((p) => p.name),
          ...availablePlayers
            .filter((p) => match.stats.some((row) => row.steam64_id === p.steamId))
            .map((p) => p.name),
        ].some((name) => name?.toLowerCase().includes(query))) &&
      (!map || match.map_name === map) &&
      (!roster || match.stats.some((player) => player.steam64_id === roster)) &&
      (!replaysOnly || hasReplay(match.id)),
  );
  const results = candidates.map((match) => matchTeams(match).outcome);
  const visibleMatches = outcome ? candidates.filter((_, i) => results[i] === outcome) : candidates;
  return { results, filtered, availableMaps, availablePlayers, visibleMatches };
}
