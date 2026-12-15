import { useState } from "react";
import { loadTeamHistory } from "../../data/team-history";
import type { TeamMatch } from "../../data/team-match";
import { useResource } from "../../data/use-resource";
import { publishedReview } from "../../replay/published";
import { browseMatches, defaultMatchFilters, type MatchFilters } from "./match-browsing";

// Keep the recent-list filters while its review and player routes are mounted.
let lastFilters = defaultMatchFilters;

export function useMatchBrowser(matches: TeamMatch[]) {
  const archive = useResource(loadTeamHistory);
  const [filtersInitiallyOpen] = useState(() => Object.values(lastFilters).some(Boolean));
  const [filters, setFilters] = useState(lastFilters);
  function updateFilters(changes: Partial<MatchFilters>) {
    lastFilters = { ...filters, ...changes };
    setFilters(lastFilters);
  }
  return {
    ...filters,
    ...browseMatches(matches, filters, (id) => !!publishedReview(id)),
    archive,
    filtersInitiallyOpen,
    updateFilters,
  };
}
