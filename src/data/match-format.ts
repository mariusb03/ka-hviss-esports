const matchDateOptions = {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
} as const;
const shortMatchDate = {
  "no-NO": new Intl.DateTimeFormat("no-NO", matchDateOptions),
  "en-GB": new Intl.DateTimeFormat("en-GB", matchDateOptions),
};

export function formatMapName(map: string | null | undefined) {
  return map ? map.replace(/^(de|cs)_/, "").toUpperCase() : "—";
}

const radarMaps = new Set(["ancient", "anubis", "cache", "cobblestone", "dust2", "inferno", "mirage", "nuke"]);

export function mapRadar(map?: string | null) {
  const name = formatMapName(map).toLowerCase();
  return radarMaps.has(name) ? `/replay-maps/${name}.png` : undefined;
}

export function mapLabel(map: string) {
  return map
    .replace(/^(de|cs)_/, "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatDate(date: string, locale: keyof typeof shortMatchDate = "en-GB") {
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? shortMatchDate[locale].format(timestamp) : "—";
}

export function formatGameMode(source: string) {
  switch (source) {
    case "matchmaking":
      return "PREMIER";
    case "matchmaking_competitive":
      return "COMPETITIVE";
    case "matchmaking_wingman":
      return "WINGMAN";
    default:
      return source.replaceAll("_", " ").toUpperCase();
  }
}

export function formatLeetifyRating(rating: number | null | undefined) {
  if (typeof rating !== "number" || !Number.isFinite(rating)) return "—";
  const value = rating * 100;
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}`;
}

export function formatCsRating(rating: number | null | undefined) {
  return rating?.toLocaleString("en-US") ?? "—";
}

export function formatRatingChange(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return value > 0 ? `+${formatCsRating(value)}` : formatCsRating(value);
}

export function formatMetric(value?: number | null, digits = 1, suffix = "") {
  return typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) + suffix : "—";
}
