import { matchRounds } from "virtual:nupix-replay-competition";
import { matchTags } from "./match-tags";
import { forecast } from "./forecast";
import { useState, useMemo } from "react";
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
  const predictions = useMemo(
    () =>
      new Map(
        matches.map((m) => [
          m.id,
          archive.data ? forecast(archive.data.matches, m) : archive.error ? null : undefined,
        ]),
      ),
    [matches, archive.data, archive.error],
  );
  const badges = useMemo(
    () =>
      new Map(matches.map((m) => [m.id, matchTags(m, matchRounds[m.id]?.results, predictions.get(m.id)?.win)])),
    [matches, predictions],
  );
  return {
    badges,
    predictions,
    ...filters,
    ...browseMatches(matches, filters, (id) => !!publishedReview(id), badges),
    archive,
    filtersInitiallyOpen,
    updateFilters,
  };
}
