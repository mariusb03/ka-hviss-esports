import type { ExtraStatLine } from "../../data/extra-match-stats.ts";
import type { ArchivedStatMatch } from "../../data/match-stat-history.ts";
import type { ReviewRound } from "../../data/match-review.ts";
import { formatLeetifyRating } from "../../data/match-format.ts";
import { players } from "../../data/players.ts";
import { story } from "../../data/career.ts";
import { spotlight, metrics, display } from "./results.ts";

export function recapAwards(rows: ExtraStatLine[]) {
  const ranked = players
    .flatMap((player) => {
      const value = rows.find((r) => r.steam64_id === player.steamId)?.leetify_rating;
      return typeof value === "number" && Number.isFinite(value) ? [{ player, value }] : [];
    })
    .sort((a, b) => b.value - a.value);
  const spread = ranked.length > 1 && ranked[0].value !== ranked[ranked.length - 1].value ? ranked : undefined;
  const awards = spotlight(rows).map(({ label, value, leaders }) => {
    const [, , title, target] = metrics.find((m) => m[1] === label)!;
    return {
      label,
      title: label === "Round MVPs" ? "Round MVP leader" : value >= target ? title : label + " leader",
      leaders,
      stat: display(value, label === "ADR" ? 100 : undefined) + " " + label,
    };
  });
  const mvp = awards.find((a) => a.label === "Round MVPs");
  const support = awards.find((a) => a.label === "Flash assists") ?? awards.find((a) => a.label === "Trade kills");
  const scenes: { title: string; leaders: typeof players; stat: string }[] = [];
  if (spread)
    scenes.push({
      title: "Top rating",
      leaders: ranked.filter((r) => r.value === ranked[0].value).map((r) => r.player),
      stat: formatLeetifyRating(ranked[0].value) + " rating",
    });
  for (const award of new Set([mvp, ...awards.slice(0, 2), support, ...awards])) {
    if (!award) continue;
    const scene = scenes.find(
      (a) =>
        a.leaders.length === award.leaders.length && a.leaders.every((player) => award.leaders.includes(player)),
    );
    if (scene) {
      if (!scene.stat.includes(" · ")) scene.stat += " · " + award.stat;
    } else if (scenes.length < 3) scenes.push({ ...award });
  }
  return { scenes, ranked };
}
export function roundStory(rounds: ReviewRound[], score: string) {
  if (!rounds.length || rounds.some((r, i) => r.number !== i + 1 || !r.winner)) return;
  const wins = rounds.filter((r) => r.winner === "main").length;
  if (score !== wins + "–" + (rounds.length - wins)) return;
  return story(rounds);
}

export function newBadges(history: ArchivedStatMatch[], id: string) {
  const current = history.find((g) => g.id === id || g.previousIds?.includes(id));
  if (!current || !Number.isFinite(Date.parse(current.finishedAt))) return [];
  const prior = history.filter((g) => Date.parse(g.finishedAt) < Date.parse(current.finishedAt));
  return players.flatMap((player) => {
    const row = current.stats.find((r) => r.steam64_id === player.steamId);
    if (!row) return [];
    return metrics.flatMap(([field, , title, target]) => {
      const value = row[field];
      if (value == null || !Number.isFinite(value) || value < target) return [];
      const earlier = prior.some((g) =>
        g.stats.some((line) => line.steam64_id === player.steamId && (line[field] ?? 0) >= target),
      );
      return earlier ? [] : [{ player, title }];
    });
  });
}
