import type { ArchivedStatMatch } from "./match-stat-history.ts";

// Starts use Valve's Steam announcements in UTC. Older date-only closures use
// the end of the announced day in Seattle. Add a new window when Valve confirms it.
const premierWindows = [
  { number: 5, start: "2026-07-08T22:50:43Z" }, // Steam /news/app/730/view/701021228894259246
  { number: 4, start: "2026-01-21T22:58:08Z", end: "2026-07-06T20:28:00Z" },
  { number: 3, start: "2025-07-16T00:00:58Z", end: "2026-01-20T08:00:00Z" },
  { number: 2, start: "2025-01-28T23:40:47Z", end: "2025-07-15T07:00:00Z" },
  { number: 1, start: "2023-09-27T21:29:33Z", end: "2025-01-28T00:56:50Z" },
] as const satisfies ReadonlyArray<{ number: number; start: string; end?: string }>;

export const premierSeasons = premierWindows.map((season) => season.number);
const seasonRanges = premierWindows.map(({ number, start, ...window }, index) => {
  const end = "end" in window ? Date.parse(window.end) : Infinity;
  const next = premierWindows[index - 1];
  return { number, start: Date.parse(start), end: next ? Math.min(end, Date.parse(next.start)) : end };
});

const calendarDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Oslo" });
export function matchDay(finishedAt: string) {
  const time = Date.parse(finishedAt);
  return Number.isFinite(time) ? calendarDay.format(time) : "";
}

const calendarYear = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", year: "numeric" });
type MatchPeriod = Pick<ArchivedStatMatch, "mode" | "finishedAt">;

function matchYear(finishedAt: string) {
  const time = Date.parse(finishedAt);
  return Number.isFinite(time) ? calendarYear.format(time) : "";
}

export function leaderboardYears(matches: readonly MatchPeriod[]) {
  return [...new Set(matches.map((match) => matchYear(match.finishedAt)).filter(Boolean))].sort(
    (a, b) => Number(b) - Number(a),
  );
}

export function premierSeasonForMatch(match: MatchPeriod) {
  if (match.mode !== "matchmaking") return;
  const finished = Date.parse(match.finishedAt);
  return seasonRanges.find((range) => range.start <= finished && finished < range.end)?.number;
}

export function filterLeaderboardMatches<T extends MatchPeriod>(matches: T[], year: string, season?: number) {
  return matches.filter(
    (match) =>
      (!year || matchYear(match.finishedAt) === year) &&
      (season === undefined || premierSeasonForMatch(match) === season),
  );
}
