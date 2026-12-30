import {
  formatExtraStat,
  lookupReplayRow,
  replayMetrics,
  teamplayMetrics,
  utilityMetrics,
  type ExtraMetric,
  type StatRow,
} from "../../data/extra-match-stats.ts";
import { formatCsRating, formatLeetifyRating, formatMetric, formatRatingChange } from "../../data/match-format.ts";
import type { ScoreboardPlayer } from "../../data/match-scoreboard";
import type { ReplayPlayerStats } from "../../replay/review";
type Value = number | null | undefined;
type Reading = { raw?: number; text: string; lower: boolean; best: boolean };
type Stat = [label: string, readings: Reading[]];
function reading(value: Value, format: (n: Value) => string = formatExtraStat, lower = false): Reading {
  const raw = typeof value === "number" && Number.isFinite(value) ? value : undefined;
  return { raw, text: format(raw), lower, best: false };
}
function stat(label: string, ...args: Parameters<typeof reading>): Stat {
  return [label, [reading(...args)]];
}
const percent = (value: Value) => formatExtraStat(value, "percent");

function extraStats(metrics: ExtraMetric[], row: StatRow): Stat[] {
  return metrics.map((metric) =>
    stat(
      metric.label,
      metric.read(row) ?? metric.fallback?.(row.feed),
      (value) => formatExtraStat(value, metric.unit),
      metric.order === "asc" || metric.id === "unused-utility" || replayMetrics.includes(metric),
    ),
  );
}

export function categories(player: ScoreboardPlayer, replayStats?: ReplayPlayerStats[]): Record<string, Stat[]> {
  const row = { feed: player, replay: lookupReplayRow(player, replayStats) };
  return {
    Performance: [
      [
        "K / D / A",
        [
          reading(player.total_kills),
          reading(player.total_deaths, undefined, true),
          reading(player.total_assists),
        ],
      ],
      stat("ADR", player.dpr, formatMetric),
      stat("Leetify rating", player.leetify_rating, formatLeetifyRating),
      stat("MVPs", player.mvps),
      stat("K/D ratio", player.kd_ratio, (n) => formatMetric(n, 2)),
      stat("Total damage", player.total_damage),
      stat("Rounds survived", player.rounds_survived_percentage, percent),
      ["3 / 4 / 5-kill rounds", [player.multi3k, player.multi4k, player.multi5k].map((n) => reading(n))],
      stat("Personal form", player.form_delta, formatLeetifyRating),
      stat("CT rating", player.ct_leetify_rating, formatLeetifyRating),
      stat("T rating", player.t_leetify_rating, formatLeetifyRating),
      stat("Premier rating after match", player.cs_rating_after, formatCsRating),
      stat("Premier rating change", player.cs_rating_change, formatRatingChange),
    ],
    Aim: [
      stat("Accuracy", player.accuracy, percent),
      stat("Accuracy on spotted enemies", player.accuracy_enemy_spotted, percent),
      stat("Spray accuracy", player.spray_accuracy, percent),
      stat("Good counter-strafes", player.counter_strafing_shots_good_ratio, percent),
      stat(
        "Time to damage",
        player.reaction_time && player.reaction_time > 0 ? player.reaction_time : undefined,
        (n) => formatExtraStat(n, "ms"),
        true,
      ),
      stat("Headshot kills", player.total_hs_kills),
      stat("Pre-aim error", player.preaim, (n) => formatMetric(n, 1, "°"), true),
    ],
    "Opening duels & clutches": [
      stat("Opening duels won", player.competition?.openingWins),
      stat("Opening duels lost", player.competition?.openingLosses, formatExtraStat, true),
      stat("Clutch wins", player.competition?.clutchWins),
    ],
    Utility: [
      stat("Flash assists", player.flash_assist),
      stat("Flashes leading to a kill", player.flashbang_leading_to_kill),
      stat("Avg. enemy flash duration", player.flashbang_hit_foe_avg_duration, (n) => formatMetric(n, 2, " s")),
      stat("Avg. HE damage to enemies", player.he_foes_damage_avg, formatMetric),
      ...extraStats(
        utilityMetrics.filter(
          (metric) => !["headshot-kills", "spray-accuracy", "time-to-damage", "mvps"].includes(metric.id),
        ),
        row,
      ),
    ],
    "Teamplay & incidents": [
      stat("Trade kill opportunities", player.trade_kill_opportunities),
      ...extraStats(
        teamplayMetrics.filter((metric) => metric.id !== "flash-assists"),
        row,
      ),
    ],
  };
}

// Compare raw readings before rounding. Missing or uniform columns have no standout.
export function teamStats(rows: ScoreboardPlayer[], active: string, replayStats?: ReplayPlayerStats[]) {
  const stats = rows.map((player) => categories(player, replayStats)[active]);
  stats[0]?.forEach(([, parts], column) => {
    parts.forEach(({ lower }, part) => {
      const readings = stats.map((row) => row[column][1][part]);
      const values = readings.flatMap((item) => item.raw ?? []);
      if (new Set(values).size < 2) return;
      const best = lower ? Math.min(...values) : Math.max(...values);
      for (const item of readings) item.best = item.raw === best;
    });
  });
  return stats;
}
