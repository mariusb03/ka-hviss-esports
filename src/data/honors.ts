import { premierSeasonForMatch } from "./leaderboard-periods.ts";
import type { ArchivedStatMatch } from "./match-stat-history.ts";
import type { ReplayVideo } from "../replay/video-format.ts";

export function streak(results: string[]) {
  let best = 0,
    current = 0;
  for (const result of results) {
    current = result === "Win" ? current + 1 : 0;
    best = Math.max(best, current);
  }
  return best;
}
export function honors(matches: ArchivedStatMatch[], id: string, clips: ReplayVideo[], peak: number | null) {
  let aces = 0,
    stars = 0,
    headshots = 0;
  const seasons = new Map<number, number>();
  for (const m of matches) {
    const row = m.stats.find((r) => r.steam64_id === id);
    if (!row) continue;
    const season = premierSeasonForMatch(m);
    const count = row.multi5k ?? 0;
    if (season) seasons.set(season, (seasons.get(season) ?? 0) + count);
    aces += count;
    stars += row.mvps ?? 0;
    headshots += row.total_hs_kills ?? 0;
  }
  const award = (label: string, rarity: string, goal: string, value: number, target = 1) => ({
    label,
    rarity,
    goal,
    value,
    target,
    earned: value >= target,
  });
  return [
    award("First star", "Common", "Round MVPs", stars),
    award("Sharp eye", "Uncommon", "Headshot kills", headshots, 100),
    award("Full house", "Rare", "Five-kill rounds", aces),
    award("Season sweep", "Epic", "Five-kill rounds in one Premier season", Math.max(0, ...seasons.values()), 3),
    award("Twenty club", "Legendary", "Recent Premier peak", peak ?? 0, 20000),
    award("Ghost", "Legendary", "Published ninja defuses", clips.filter((c) => c.kind === "ninja-defuse").length),
    award(
      "Last alive",
      "Mythic",
      "Published 1v5 clutch wins",
      clips.filter((c) => c.kind === "clutch" && c.clutch === 5).length,
    ),
    award(
      "Lights out",
      "Epic",
      "Teammates blinded in one published team flash",
      Math.max(0, ...clips.filter((c) => c.kind === "team-flash").map((c) => c.affected ?? 0)),
      4,
    ),
  ];
}
