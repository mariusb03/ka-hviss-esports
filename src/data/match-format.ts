const shortMatchDate = new Intl.DateTimeFormat("no-NO", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Oslo",
});

export function formatMapName(map: string | null | undefined) {
  return map ? map.replace(/^(de|cs)_/, "").toUpperCase() : "—";
}

export function mapLabel(map: string) {
  return map
    .replace(/^(de|cs)_/, "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function formatDate(date: string) {
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? shortMatchDate.format(timestamp) : "—";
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
