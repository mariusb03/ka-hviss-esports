import { players } from "../../data/players.ts";
import { matchTeams, type TeamMatch } from "../../data/team-match.ts";

export const defaultMatchFilters = { map: "", roster: "", outcome: "", replaysOnly: false };
export type MatchFilters = typeof defaultMatchFilters;

export function browseMatches(matches: TeamMatch[], filters: MatchFilters, hasReplay: (id: string) => boolean) {
  const { map, roster, outcome, replaysOnly } = filters;
  const filtered = Boolean(map || roster || outcome || replaysOnly);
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
  const visibleMatches = matches.filter(
    (match) =>
      (!map || match.map_name === map) &&
      (!roster || match.stats.some((player) => player.steam64_id === roster)) &&
      (!outcome || matchTeams(match).outcome === outcome) &&
      (!replaysOnly || hasReplay(match.id)),
  );
  return { filtered, availableMaps, availablePlayers, visibleMatches };
}
