type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isOptionalString = (value: unknown) => value == null || typeof value === "string";

function optionalNumbers(object: JsonObject, keys: readonly string[]) {
  return keys.every((key) => object[key] == null || isFiniteNumber(object[key]));
}

function optionalNumberObject(value: unknown, keys: readonly string[]) {
  return value == null || (isObject(value) && optionalNumbers(value, keys));
}

function isRecentMatch(value: unknown) {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.finished_at === "string" &&
    isOptionalString(value.map_name) &&
    isOptionalString(value.outcome) &&
    optionalNumbers(value, ["rank", "rank_type", "leetify_rating"])
  );
}

export function isProfilePayload(value: unknown) {
  return (
    isObject(value) &&
    isOptionalString(value.name) &&
    isOptionalString(value.steam64_id) &&
    optionalNumberObject(value.ranks, ["leetify", "premier", "faceit", "faceit_elo"]) &&
    optionalNumberObject(value.rating, ["aim", "positioning", "utility"]) &&
    optionalNumberObject(value.stats, ["accuracy_head", "reaction_time_ms", "spray_accuracy"]) &&
    (value.recent_matches == null ||
      (Array.isArray(value.recent_matches) && value.recent_matches.every(isRecentMatch)))
  );
}

const playerNumbers = [
  "initial_team_number",
  "total_kills",
  "total_deaths",
  "total_assists",
  "total_hs_kills",
  "kd_ratio",
  "leetify_rating",
  "total_damage",
  "rounds_count",
  "dpr",
  "trade_kill_opportunities",
  "trade_kill_attempts",
  "trade_kills_succeed",
  "flash_assist",
  "utility_on_death_avg",
];

function isPlayerStats(value: unknown) {
  return (
    isObject(value) &&
    typeof value.steam64_id === "string" &&
    isOptionalString(value.name) &&
    optionalNumbers(value, playerNumbers)
  );
}

function isTeamScore(value: unknown) {
  return isObject(value) && isFiniteNumber(value.team_number) && isFiniteNumber(value.score);
}

function isMatch(value: unknown) {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.finished_at === "string" &&
    typeof value.data_source === "string" &&
    isOptionalString(value.data_source_match_id) &&
    isOptionalString(value.map_name) &&
    (value.team_scores === undefined ||
      (Array.isArray(value.team_scores) && value.team_scores.every(isTeamScore))) &&
    Array.isArray(value.stats) &&
    value.stats.every(isPlayerStats)
  );
}

// These structural checks allow incomplete histories and leave domain rules to consumers.
export function isMatchHistoryPayload(value: unknown) {
  return Array.isArray(value) && value.every(isMatch);
}
