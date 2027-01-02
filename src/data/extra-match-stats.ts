import { normalizeDemoName, type ReplayPlayerStats } from "../replay/review.ts";

export type ExtraStatLine = {
  steam64_id: string;
  name: string;
  initial_team_number: number;
  total_kills?: number | null;
  leetify_rating?: number | null;
  total_hs_kills?: number | null;
  flashbang_hit_friend?: number | null;
  flashbang_hit_foe?: number | null;
  flash_assist?: number | null;
  trade_kills_succeed?: number | null;
  traded_deaths_succeed?: number | null;
  he_thrown?: number | null;
  smoke_thrown?: number | null;
  molotov_thrown?: number | null;
  flashbang_thrown?: number | null;
  utility_on_death_avg?: number | null;
  spray_accuracy?: number | null;
  reaction_time?: number | null;
  mvps?: number | null;
  accuracy_enemy_spotted?: number | null;
  he_foes_damage_avg?: number | null;
  dpr?: number | null;
  rounds_survived_percentage?: number | null;
  multi3k?: number | null;
  multi4k?: number | null;
  multi5k?: number | null;
  trade_kill_opportunities?: number | null;
  flashbang_leading_to_kill?: number | null;
};
export type ExtraStatMatch = { id: string; stats: ExtraStatLine[] };
export type StatRow = { feed?: ExtraStatLine; replay?: ReplayPlayerStats };
type Value = number | null | undefined;
type StatUnit = "count" | "money" | "percent" | "ms" | "decimal";
export type ExtraMetric = {
  id: string;
  label: string;
  source: "demo" | "leetify";
  unit?: StatUnit;
  order?: "asc";
  read: (row: StatRow) => Value;
  fallback?: (feed?: ExtraStatLine) => Value;
};

export const performanceMetrics: ExtraMetric[] = [
  { id: "adr", label: "Damage per round", source: "leetify", unit: "decimal", read: ({ feed }) => feed?.dpr },
  {
    id: "survival",
    label: "Rounds survived",
    source: "leetify",
    unit: "percent",
    read: ({ feed }) => feed?.rounds_survived_percentage,
  },
  {
    id: "big-rounds",
    label: "3+ kill rounds",
    source: "leetify",
    read: ({ feed }) => {
      const counts = [feed?.multi3k, feed?.multi4k, feed?.multi5k];
      if (counts.every((value): value is number => typeof value === "number" && Number.isFinite(value))) {
        return counts.reduce((sum, value) => sum + value, 0);
      }
    },
  },
  {
    id: "match-rating",
    label: "The Carry · Leetify",
    source: "leetify",
    unit: "decimal",
    read: ({ feed }) => (feed?.leetify_rating != null ? feed.leetify_rating * 100 : undefined),
  },
  {
    id: "headshot-share",
    label: "Human Aimbot · HS%",
    source: "leetify",
    unit: "percent",
    read: ({ feed }) =>
      feed?.total_kills && feed.total_kills > 0 && feed.total_hs_kills != null
        ? feed.total_hs_kills / feed.total_kills
        : undefined,
  },
  { id: "aces", label: "Aces", source: "leetify", read: ({ feed }) => feed?.multi5k },
];

export const replayMetrics: ExtraMetric[] = [
  { id: "team-kills", label: "Team kills", source: "demo", read: ({ replay }) => replay?.teamKills },
  {
    id: "team-flashed",
    label: "Team flashed",
    source: "demo",
    read: ({ replay }) => replay?.teamFlashes,
    fallback: (feed) => feed?.flashbang_hit_friend,
  },
  { id: "friendly-damage", label: "Friendly HP damage", source: "demo", read: ({ replay }) => replay?.teamDamage },
  { id: "self-flashes", label: "Self-flashes", source: "demo", read: ({ replay }) => replay?.selfFlashes },
  { id: "fall-deaths", label: "Fall deaths", source: "demo", read: ({ replay }) => replay?.fallDeaths },
  {
    id: "self-eliminations",
    label: "Self-eliminations",
    source: "demo",
    read: ({ replay }) => replay?.selfEliminations,
  },
];
export const teamplayMetrics: ExtraMetric[] = [
  ...replayMetrics,
  { id: "trade-kills", label: "Trade kills", source: "leetify", read: ({ feed }) => feed?.trade_kills_succeed },
  {
    id: "deaths-traded",
    label: "Deaths traded",
    source: "leetify",
    read: ({ feed }) => feed?.traded_deaths_succeed,
  },
  { id: "flash-assists", label: "Flash assists", source: "leetify", read: ({ feed }) => feed?.flash_assist },
];
export const utilityMetrics: ExtraMetric[] = [
  {
    id: "enemies-flashed",
    label: "Enemies flashed",
    source: "leetify",
    read: ({ feed }) => feed?.flashbang_hit_foe,
  },
  { id: "flashes-thrown", label: "Flashes thrown", source: "leetify", read: ({ feed }) => feed?.flashbang_thrown },
  { id: "smokes-thrown", label: "Smokes thrown", source: "leetify", read: ({ feed }) => feed?.smoke_thrown },
  { id: "hes-thrown", label: "HEs thrown", source: "leetify", read: ({ feed }) => feed?.he_thrown },
  { id: "fire-grenades", label: "Fire grenades", source: "leetify", read: ({ feed }) => feed?.molotov_thrown },
  {
    id: "unused-utility",
    label: "Unused utility / death",
    source: "leetify",
    unit: "money",
    read: ({ feed }) => feed?.utility_on_death_avg,
  },
  { id: "headshot-kills", label: "Headshot kills", source: "leetify", read: ({ feed }) => feed?.total_hs_kills },
  {
    id: "spray-accuracy",
    label: "Spray accuracy",
    source: "leetify",
    unit: "percent",
    read: ({ feed }) => feed?.spray_accuracy,
  },
  {
    id: "time-to-damage",
    label: "Time to damage",
    source: "leetify",
    unit: "ms",
    order: "asc",
    read: ({ feed }) => feed?.reaction_time,
  },
  { id: "mvps", label: "MVPs", source: "leetify", read: ({ feed }) => feed?.mvps },
];

export const isAverage = (metric: ExtraMetric) => metric.unit !== undefined && metric.unit !== "count";
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function formatExtraStat(value: Value, unit: StatUnit = "count") {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  if (unit === "money") return money.format(value);
  if (unit === "percent") return `${(value * 100).toFixed(1)}%`;
  if (unit === "decimal") return value.toFixed(1);
  if (unit === "ms") return `${integer.format(value * 1000)} ms`;
  return integer.format(value);
}

export function lookupReplayRow<T extends Pick<ReplayPlayerStats, "name" | "initialSide">>(
  player: ExtraStatLine,
  stats?: readonly T[],
) {
  if (!stats?.length || typeof player.name !== "string") return;
  const side = player.initial_team_number === 2 ? "T" : player.initial_team_number === 3 ? "CT" : undefined;
  const name = normalizeDemoName(player.name);
  const teammates = stats.filter(
    (row) => normalizeDemoName(row.name) === name && (!side || row.initialSide === side),
  );
  return teammates.length === 1 ? teammates[0] : undefined;
}

export type StatLeader = { id: string; name: string; value: number; matches: number; rank: number };

export function buildExtraLeaders(
  matches: ExtraStatMatch[],
  replays: ReadonlyMap<string, ReplayPlayerStats[]>,
  roster: ReadonlyMap<string, string>,
  perMatch = false,
  minimum = 1,
) {
  const uniqueMatches = new Map(matches.map((match) => [match.id, match]));
  const covered = new Set<string>();
  const samples: { id: string; row: StatRow; match: string }[] = [];
  for (const [id, match] of uniqueMatches) {
    const seen = new Set<string>();
    for (const feed of match.stats) {
      const player = feed.steam64_id;
      if (!roster.has(player) || seen.has(player)) continue;
      seen.add(player);
      const replay = lookupReplayRow(feed, replays.get(id));
      if (replay) covered.add(id);
      samples.push({ id: player, row: { feed, replay }, match: id });
    }
  }
  const rankings = new Map<string, StatLeader[]>();
  const previous = new Map<string, StatLeader[]>();
  // History is newest first. A demo-only stat may have a different latest
  // match than a feed stat. Remove that entire match from its own baseline.
  for (const metric of [...performanceMetrics, ...teamplayMetrics, ...utilityMetrics]) {
    const totals = new Map<string, { total: number; count: number; prior: number; priorCount: number }>();
    let latest: string | undefined;
    for (const { id, row, match } of samples) {
      const value = metric.read(row);
      if (value == null || !Number.isFinite(value) || (metric.unit === "ms" && value <= 0)) continue;
      latest ??= match;
      const t = totals.get(id) ?? { total: 0, count: 0, prior: 0, priorCount: 0 };
      t.total += value;
      t.count++;
      if (match !== latest) {
        t.prior += value;
        t.priorCount++;
      }
      totals.set(id, t);
    }
    const rank = (prior: boolean) => {
      const leaders: Omit<StatLeader, "rank">[] = [];
      for (const [id, t] of totals) {
        const matches = prior ? t.priorCount : t.count;
        if (matches < Math.max(1, minimum)) continue;
        const value = prior ? t.prior : t.total;
        leaders.push({
          id,
          name: roster.get(id) ?? id,
          matches,
          value: perMatch || isAverage(metric) ? value / matches : value,
        });
      }
      leaders.sort(
        (a, b) =>
          (metric.order === "asc" ? a.value - b.value : b.value - a.value) ||
          b.matches - a.matches ||
          a.name.localeCompare(b.name),
      );
      let rank = 0;
      return leaders.map((leader, index) => {
        if (leader.value !== leaders[index - 1]?.value) rank = index + 1;
        return { ...leader, rank };
      });
    };
    rankings.set(metric.id, rank(false));
    if (latest !== undefined) previous.set(metric.id, rank(true));
  }
  return { rankings, previous, matchCount: uniqueMatches.size, replayCount: covered.size };
}
