import { summarizePlayerMaps } from "../../shared/player-maps.ts";
import { finiteRatio, isNonnegativeFinite } from "../../shared/statistics.ts";
import type { PlayerStats } from "../domain/match/matchTypes.ts";
import {
  getMatchResult,
  getPlayerStats,
  getRatingChange,
  type PlayerApiResponse,
  type PlayerProfile,
} from "../domain/playerReport.ts";
import { buildRatingMap, summarizePremierForm } from "../domain/rating/premierRating.ts";
import type { PlayerDataProvider } from "./ports/PlayerDataProvider.ts";

export type PlayerView = "raw" | "report" | "comparison";
export type RawPlayerResponse = { profile: PlayerProfile; matches: unknown };

export async function getPlayer(
  provider: PlayerDataProvider,
  steamId: string,
  view: PlayerView,
): Promise<RawPlayerResponse | PlayerReport | ComparisonData> {
  if (view === "raw") {
    const [profile, matches] = await Promise.all([provider.profile(steamId), provider.rawMatches(steamId)]);
    return { profile, matches };
  }

  const [profile, matches] = await Promise.all([provider.profile(steamId), provider.matches(steamId)]);
  const data = { profile, matches };
  return view === "report" ? playerReport(data, steamId) : comparison(data, steamId);
}

function average(sample: (number | null | undefined)[]) {
  const values = sample.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return finiteRatio(
    values.reduce((sum, value) => sum + value, 0),
    values.length,
  );
}

function recentForm(rows: PlayerStats[]) {
  let kdKills = 0;
  let deaths = 0;
  let hsKills = 0;
  let headshots = 0;
  for (const row of rows) {
    if (!isNonnegativeFinite(row.total_kills)) continue;
    if (isNonnegativeFinite(row.total_deaths)) {
      kdKills += row.total_kills;
      deaths += row.total_deaths;
    }
    if (isNonnegativeFinite(row.total_hs_kills) && row.total_hs_kills <= row.total_kills) {
      hsKills += row.total_kills;
      headshots += row.total_hs_kills;
    }
  }
  const hsRatio = finiteRatio(headshots, hsKills);
  return {
    kd: finiteRatio(kdKills, deaths),
    hsPercentage: hsRatio === null ? null : hsRatio * 100,
    leetifyRating: average(rows.map((row) => row.leetify_rating)),
    damagePerRound: average(rows.map((row) => row.dpr)),
  };
}

function matchStats(row: PlayerStats) {
  const {
    steam64_id,
    initial_team_number,
    total_kills,
    total_deaths,
    total_assists,
    kd_ratio,
    dpr,
    leetify_rating,
  } = row;
  return {
    steam64_id,
    initial_team_number,
    total_kills,
    total_deaths,
    total_assists,
    kd_ratio,
    dpr,
    leetify_rating,
  };
}

// Keep every match ID for pairing, but only send this player's line.
export function comparison({ profile, matches }: PlayerApiResponse, steamId: string) {
  const premier = summarizePremierForm(profile);
  return {
    premier: {
      ...premier,
      recent: premier.recent.map(({ id, map_name, finished_at, outcome, change }) => ({
        id,
        map_name,
        finished_at,
        outcome,
        change,
      })),
    },
    maps: summarizePlayerMaps(matches, steamId),
    matches: matches.flatMap((match) => {
      const row = getPlayerStats(match, steamId);
      if (!row) return [];
      const { id, map_name, data_source, finished_at, team_scores } = match;
      return [{ id, map_name, data_source, finished_at, team_scores, stats: [matchStats(row)] }];
    }),
  };
}

export function playerReport({ profile, matches }: PlayerApiResponse, steamId: string, now = Date.now()) {
  const changes = buildRatingMap(profile.recent_matches ?? []);
  const currentRating = profile.ranks?.premier ?? null;
  const ratings = [...changes.values()].map((entry) => entry.after);
  if (currentRating !== null) ratings.push(currentRating);
  const recent = matches
    .flatMap((match) => {
      if (!Number.isFinite(Date.parse(match.finished_at))) return [];
      const stats = getPlayerStats(match, steamId);
      return stats ? [{ match, stats }] : [];
    })
    .sort((a, b) => Date.parse(b.match.finished_at) - Date.parse(a.match.finished_at))
    .slice(0, 10);
  const { aim, positioning, utility } = profile.rating ?? {};
  const { reaction_time_ms, accuracy_head, spray_accuracy } = profile.stats ?? {};
  return {
    currentRating,
    peakRating: ratings.length ? Math.max(...ratings) : null,
    changes: [1, 7, 30].map((days) => getRatingChange(profile.recent_matches ?? [], currentRating, days, now)),
    profile: { rating: { aim, positioning, utility }, stats: { reaction_time_ms, accuracy_head, spray_accuracy } },
    summary: recentForm(recent.map((row) => row.stats)),
    mapPerformance: summarizePlayerMaps(matches, steamId),
    detailedMatches: recent.map(({ match, stats }) => {
      const { id, map_name, data_source, finished_at } = match;
      const {
        trade_kill_opportunities,
        trade_kill_attempts,
        trade_kills_succeed,
        flash_assist,
        utility_on_death_avg,
      } = stats;
      return {
        id,
        map_name,
        data_source,
        finished_at,
        ...getMatchResult(match, steamId),
        ratingData: changes.get(id),
        stats: {
          ...matchStats(stats),
          trade_kill_opportunities,
          trade_kill_attempts,
          trade_kills_succeed,
          flash_assist,
          utility_on_death_avg,
        },
      };
    }),
  };
}

export type PlayerReport = ReturnType<typeof playerReport>;
export type ComparisonData = ReturnType<typeof comparison>;
