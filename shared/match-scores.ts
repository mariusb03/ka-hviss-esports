import { uniquePlayerRows } from "./players.ts";

export type TeamScore = { team_number: number; score: number };

function isValidScore(entry: TeamScore | undefined) {
  return (
    !!entry &&
    Number.isInteger(entry.team_number) &&
    entry.team_number > 0 &&
    Number.isInteger(entry.score) &&
    entry.score >= 0
  );
}

export function validTeamScores(
  scores: readonly TeamScore[] | null | undefined,
): [TeamScore, TeamScore] | undefined {
  if (scores?.length !== 2) return undefined;
  const [first, second] = scores;
  if (!isValidScore(first) || !isValidScore(second) || first.team_number === second.team_number) return undefined;
  return [first, second];
}

export function scoreForTeam(scores: readonly TeamScore[] | null | undefined, team: number) {
  const sides = validTeamScores(scores);
  if (!sides) return null;
  const [first, second] = sides;
  if (team === first.team_number) return { own: first.score, opponent: second.score };
  if (team === second.team_number) return { own: second.score, opponent: first.score };
  return null;
}

// Eligibility is separate from orientation. A split roster can still review the match.
export function rosterSides(
  scores: readonly TeamScore[] | null | undefined,
  roster: readonly { steam64_id: string; initial_team_number?: number | null }[],
): [TeamScore, TeamScore] | undefined {
  const sides = validTeamScores(scores);
  if (!sides) return undefined;
  const [first, second] = sides;
  const distinct = uniquePlayerRows(roster);
  const count = (side: TeamScore) => distinct.filter((row) => row.initial_team_number === side.team_number).length;
  const a = count(first);
  const b = count(second);
  if (a === b || Math.max(a, b) < 2) return undefined;
  return a > b ? [first, second] : [second, first];
}
