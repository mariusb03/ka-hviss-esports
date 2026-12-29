import {
  formatExtraStat,
  lookupReplayRow,
  teamplayMetrics,
  utilityMetrics,
  type ExtraMetric,
  type StatRow,
} from "../../data/extra-match-stats";
import { formatCsRating, formatLeetifyRating, formatMetric, formatRatingChange } from "../../data/match-format";
import type { ScoreboardPlayer } from "../../data/match-scoreboard";
import type { ReplayPlayerStats } from "../../replay/review";
type Stat = [label: string, value: string];
const percent = (value?: number | null) => formatExtraStat(value, "percent");
const count = (value?: number | null) => formatExtraStat(value);

function extraStats(metrics: ExtraMetric[], row: StatRow): Stat[] {
  return metrics.map((metric) => [
    metric.label,
    formatExtraStat(metric.read(row) ?? metric.fallback?.(row.feed), metric.unit),
  ]);
}

export function categories(player: ScoreboardPlayer, replayStats?: ReplayPlayerStats[]): Record<string, Stat[]> {
  const row = { feed: player, replay: lookupReplayRow(player, replayStats) };
  return {
    Performance: [
      ["K / D / A", [player.total_kills, player.total_deaths, player.total_assists].map(count).join(" / ")],
      ["ADR", formatMetric(player.dpr)],
      ["Leetify rating", formatLeetifyRating(player.leetify_rating)],
      ["MVPs", count(player.mvps)],
      ["K/D ratio", formatMetric(player.kd_ratio, 2)],
      ["Total damage", count(player.total_damage)],
      ["Rounds survived", percent(player.rounds_survived_percentage)],
      ["3 / 4 / 5-kill rounds", [player.multi3k, player.multi4k, player.multi5k].map(count).join(" / ")],
      ["Personal form", formatLeetifyRating(player.form_delta)],
      ["CT rating", formatLeetifyRating(player.ct_leetify_rating)],
      ["T rating", formatLeetifyRating(player.t_leetify_rating)],
      ["Premier rating after match", formatCsRating(player.cs_rating_after)],
      ["Premier rating change", formatRatingChange(player.cs_rating_change)],
    ],
    Aim: [
      ["Accuracy", percent(player.accuracy)],
      ["Accuracy on spotted enemies", percent(player.accuracy_enemy_spotted)],
      ["Spray accuracy", percent(player.spray_accuracy)],
      ["Good counter-strafes", percent(player.counter_strafing_shots_good_ratio)],
      [
        "Time to damage",
        formatExtraStat(player.reaction_time && player.reaction_time > 0 ? player.reaction_time : undefined, "ms"),
      ],
      ["Headshot kills", count(player.total_hs_kills)],
      ["Pre-aim error", formatMetric(player.preaim, 1, "°")],
    ],
    "Opening duels & clutches": [
      ["Opening duels won", count(player.competition?.openingWins)],
      ["Opening duels lost", count(player.competition?.openingLosses)],
      ["Clutch wins", count(player.competition?.clutchWins)],
    ],
    Utility: [
      ["Flash assists", count(player.flash_assist)],
      ["Flashes leading to a kill", count(player.flashbang_leading_to_kill)],
      ["Avg. enemy flash duration", formatMetric(player.flashbang_hit_foe_avg_duration, 2, " s")],
      ["Avg. HE damage to enemies", formatMetric(player.he_foes_damage_avg)],
      ...extraStats(
        utilityMetrics.filter(
          (metric) => !["headshot-kills", "spray-accuracy", "time-to-damage", "mvps"].includes(metric.id),
        ),
        row,
      ),
    ],
    "Teamplay & incidents": [
      ["Trade kill opportunities", count(player.trade_kill_opportunities)],
      ...extraStats(
        teamplayMetrics.filter((metric) => metric.id !== "flash-assists"),
        row,
      ),
    ],
  };
}
