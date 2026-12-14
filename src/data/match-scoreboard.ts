import { formatExtraStat, type ExtraStatLine } from "./extra-match-stats.ts";
import { formatCsRating, formatLeetifyRating, formatMetric, formatRatingChange } from "./match-format.ts";

export type ScoreboardPlayer = ExtraStatLine & {
  total_kills: number;
  total_deaths: number;
  total_assists: number;
  kd_ratio?: number | null;
  leetify_rating: number | null;
  dpr?: number | null;
  cs_rating_before?: number | null;
  cs_rating_after?: number | null;
  cs_rating_change?: number | null;
  form_delta?: number | null;
  form_matches?: number;
  accuracy?: number | null;
  preaim?: number | null;
  counter_strafing_shots_good_ratio?: number | null;
  total_damage?: number | null;
  flashbang_hit_foe_avg_duration?: number | null;
  ct_leetify_rating?: number | null;
  t_leetify_rating?: number | null;
  competition?: {
    kast?: { credited: number; rounds: number };
    openingWins: number;
    openingLosses: number;
    clutchWins: number;
  };
};

type StatValue = number | null | undefined;
type Direction = "ascending" | "descending";
export type ScoreboardStat = {
  id: string;
  label: string;
  name?: string;
  subtitle?: string;
  description?: string;
  read: (player: ScoreboardPlayer) => StatValue;
  format?: (value: StatValue) => string;
  lowerIsBetter?: boolean;
  signed?: boolean;
};
export type ScoreboardColumn = "player" | ScoreboardStat;
export type ScoreboardSort = { column: ScoreboardColumn; direction: Direction };

const knownNumber = (value: StatValue): value is number => typeof value === "number" && Number.isFinite(value);
const playerName = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

export const scoreboardStats: readonly ScoreboardStat[] = [
  { id: "kills", label: "K", name: "Kills", read: (player) => player.total_kills },
  { id: "deaths", label: "D", name: "Deaths", read: (player) => player.total_deaths, lowerIsBetter: true },
  { id: "assists", label: "A", name: "Assists", read: (player) => player.total_assists },
  { id: "cs-rating", label: "CS Rating", read: (player) => player.cs_rating_after, format: formatCsRating },
  {
    id: "change",
    label: "Change",
    name: "CS Rating change",
    read: (player) => player.cs_rating_change,
    format: formatRatingChange,
    signed: true,
  },
  {
    id: "leetify",
    label: "Leetify",
    name: "Leetify match rating",
    subtitle: "Match rating",
    read: (player) => player.leetify_rating,
    format: formatLeetifyRating,
    signed: true,
  },
  {
    id: "personal-form",
    label: "Personal form",
    subtitle: "vs. own average",
    description: "This match’s Leetify Rating compared with the player’s previous 5–20 matches in this mode",
    read: (player) => player.form_delta,
    format: formatLeetifyRating,
    signed: true,
  },
  { id: "kd", label: "K/D", read: (player) => player.kd_ratio, format: (value) => formatMetric(value, 2) },
  {
    id: "kast",
    label: "KAST",
    description:
      "Rounds with a kill, assist, survival or death traded within 5 seconds. Requires complete demo stats.",
    read: (p) => (p.competition?.kast ? p.competition.kast.credited / p.competition.kast.rounds : undefined),
    format: (v) => formatMetric(v == null ? null : v * 100, 1, "%"),
  },
  { id: "adr", label: "ADR", read: (player) => player.dpr, format: (value) => formatMetric(value, 1) },
  {
    id: "headshots",
    label: "HS%",
    name: "Headshot percentage",
    description: "Headshot kills as a share of all kills",
    read: (player) =>
      knownNumber(player.total_hs_kills) && player.total_kills > 0
        ? player.total_hs_kills / player.total_kills
        : undefined,
    format: (value) => formatExtraStat(value, "percent"),
  },
  {
    id: "time-to-damage",
    label: "Time to damage",
    description: "Average time from spotting an enemy to damaging them",
    read: ({ reaction_time }) => (knownNumber(reaction_time) && reaction_time > 0 ? reaction_time : undefined),
    format: (value) => formatExtraStat(value, "ms"),
    lowerIsBetter: true,
  },
];

export function nextScoreboardSort(current: ScoreboardSort | undefined, column: ScoreboardColumn): ScoreboardSort {
  const ascending =
    current?.column === column ? current.direction === "descending" : column === "player" || column.lowerIsBetter;
  return { column, direction: ascending ? "ascending" : "descending" };
}

export function sortScoreboardPlayers(players: ScoreboardPlayer[], sort?: ScoreboardSort) {
  if (!sort) return players;
  const { column, direction } = sort;
  const multiplier = direction === "ascending" ? 1 : -1;
  if (column === "player") return players.toSorted((a, b) => multiplier * playerName.compare(a.name, b.name));
  return players.toSorted((a, b) => {
    const first = column.read(a);
    const second = column.read(b);
    if (!knownNumber(first)) return knownNumber(second) ? 1 : 0;
    if (!knownNumber(second)) return -1;
    return multiplier * (first - second);
  });
}

export function bestScoreboardValue(players: ScoreboardPlayer[], column: ScoreboardStat) {
  const values = players.map(column.read).filter(knownNumber);
  if (values.length) return column.lowerIsBetter ? Math.min(...values) : Math.max(...values);
}
