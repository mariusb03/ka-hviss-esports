import { matchRounds } from "virtual:nupix-replay-competition";
import { matchTags } from "./match-tags";
import { forecast } from "./forecast";
import { useState, useMemo } from "react";
import { loadTeamHistory } from "../../data/team-history";
import { matchTeams, type TeamMatch } from "../../data/team-match";
import { useResource } from "../../data/use-resource";
import { publishedReview } from "../../replay/published";
import { browseMatches, defaultMatchFilters, type MatchFilters } from "./match-browsing";

// Keep the recent-list filters while its review and player routes are mounted.
let lastLimit = 5;
let lastBoard = "";
let lastFilters = defaultMatchFilters;

export function useMatchBrowser(matches: TeamMatch[]) {
  const [limit, show] = useState(lastLimit);
  function setLimit(next: number) {
    lastLimit = next;
    show(next);
  }
  const [expanded, setExpanded] = useState(lastBoard);
  function expand(id: string) {
    lastBoard = id;
    setExpanded(id);
  }
  const archive = useResource(loadTeamHistory);
  const [filtersInitiallyOpen] = useState(() => Object.values(lastFilters).some(Boolean));
  const [filters, setFilters] = useState(lastFilters);
  function updateFilters(changes: Partial<MatchFilters>) {
    lastFilters = { ...filters, ...changes };
    setFilters(lastFilters);
  }
  const predictions = useMemo(() => {
    function estimate(match: TeamMatch) {
      if (!matchTeams(match).main || archive.data?.incomplete || archive.error) return null;
      return archive.data ? forecast(archive.data.matches, match) : undefined;
    }
    return new Map(matches.map((match) => [match.id, estimate(match)]));
  }, [matches, archive.data, archive.error]);
  const badges = useMemo(
    () =>
      new Map(matches.map((m) => [m.id, matchTags(m, matchRounds[m.id]?.results, predictions.get(m.id)?.win)])),
    [matches, predictions],
  );
  return {
    limit,
    setLimit,
    expanded,
    expand,
    badges,
    predictions,
    ...filters,
    ...browseMatches(matches, filters, (id) => !!publishedReview(id), badges),
    archive,
    filtersInitiallyOpen,
    updateFilters,
  };
}
