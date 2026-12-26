import { playerIds } from "../../shared/players.ts";
import { groupMatches, type PlayerResult } from "../domain/match/matchAggregation.ts";
import { findMatchGroup, leaderboardKey } from "../domain/match/matchIdentity.ts";
import { leaderboardMapResult, rosterStats, teamMatchesNewestFirst } from "../domain/match/matchRules.ts";
import type { Match, PlayerHistory } from "../domain/match/matchTypes.ts";
import { buildPersonalForm } from "../domain/rating/personalForm.ts";
import { buildRatingMap } from "../domain/rating/premierRating.ts";
import { availableRoster } from "./availableRoster.ts";
import type { PlayerDataProvider } from "./ports/PlayerDataProvider.ts";

// Leave headroom for serialization and network transit inside the browser deadline.
const matchBudget = 12_000;
const leaderboardBudget = 7_000;
const profileCap = 3_000;
const minimumProfileBudget = 1_500;

export type TeamMatchQuery =
  | { kind: "single"; matchId: string }
  | { kind: "leaderboards" }
  | { kind: "recent"; limit: 9 | 18 };

export type TeamMatchResult =
  | { kind: "histories-unavailable" }
  | { kind: "unknown-match" }
  | { kind: "ineligible-match" }
  | { kind: "single"; match: Match; availableHistories: number; profilesComplete: boolean }
  | {
      kind: "leaderboards";
      availableHistories: number;
      count: number;
      rows: () => ReturnType<typeof leaderboardRow>[];
    }
  | { kind: "recent"; matches: Match[]; availableHistories: number; profilesComplete: boolean };

export async function getTeamMatches(
  provider: Pick<PlayerDataProvider, "profile" | "matches">,
  query: TeamMatchQuery,
  now: () => number = () => performance.now(),
): Promise<TeamMatchResult> {
  const leaderboard = query.kind === "leaderboards";
  const budget = leaderboard ? leaderboardBudget : matchBudget;
  const deadline = now() + budget;
  const histories = await availableRoster(async (steamId) => ({
    steamId,
    matches: await provider.matches(steamId, budget),
  }));
  const availableHistories = histories.length;
  if (!availableHistories) return { kind: "histories-unavailable" };

  const id = query.kind === "single" ? query.matchId : undefined;
  const loaded = await loadTeamMatches(provider, histories, id, leaderboard, () => Math.floor(deadline - now()));
  if (!loaded) return { kind: "unknown-match" };
  const { matches, profilesComplete } = loaded;

  if (query.kind === "single") {
    return matches.length
      ? { kind: "single", match: matches[0], availableHistories, profilesComplete }
      : { kind: "ineligible-match" };
  }
  // An undated match can still be opened by ID but cannot belong to a chronological feed.
  const dated = matches.filter((match) => Number.isFinite(Date.parse(match.finished_at)));
  switch (query.kind) {
    case "leaderboards":
      return {
        kind: "leaderboards",
        availableHistories,
        count: dated.length,
        rows: () => dated.map(leaderboardRow),
      };
    case "recent":
      return { kind: "recent", matches: dated.slice(0, query.limit), availableHistories, profilesComplete };
  }
}

function leaderboardRow(match: Match) {
  const roster = rosterStats(match, playerIds);
  return {
    id: match.id,
    key: leaderboardKey(match),
    finishedAt: match.finished_at,
    mode: match.data_source,
    map: match.map_name,
    teamScore: leaderboardMapResult(match, roster),
    stats: roster,
  };
}

export async function loadTeamMatches(
  client: Pick<PlayerDataProvider, "profile">,
  histories: PlayerHistory[],
  id?: string,
  leaderboards = false,
  remaining: () => number = () => profileCap,
) {
  const group = id ? findMatchGroup(histories, id) : undefined;
  if (id && !group) return undefined;
  const selected = group?.histories ?? histories;
  let profilesComplete = true;
  const enriched = await Promise.all(
    selected.map(async (history): Promise<PlayerResult> => {
      if (!history.matches.length || (leaderboards && !id))
        return { ...history, ratings: new Map(), form: new Map() };
      // A missing Premier rank must never remove a teammate from a match.
      let ratings: PlayerResult["ratings"] = new Map();
      const timeout = Math.min(profileCap, remaining());
      if (timeout < minimumProfileBudget) {
        profilesComplete = false;
      } else {
        try {
          const profile = await client.profile(history.steamId, timeout);
          ratings = buildRatingMap(profile.recent_matches ?? []);
        } catch {
          profilesComplete = false;
        }
      }
      return { ...history, ratings, form: buildPersonalForm(history.matches, history.steamId) };
    }),
  );
  const grouped = groupMatches(enriched, group?.key);
  return { matches: teamMatchesNewestFirst(grouped.values(), playerIds), profilesComplete };
}
