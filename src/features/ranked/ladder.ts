import { players, type Player } from "../../data/players.ts";
import { members } from "../../data/hub.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";

const calendar = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", timeZone: "Europe/Oslo" });
export const monthOf = (time: number) => calendar.format(time);
export const divisions = ["Iron", "Copper", "Jade", "Sapphire", "Solar"] as const;
export const threshold = 90;
type Result = "W" | "D" | "L";
type Step = {
  game: Game;
  result: Result;
  tier: number;
  points: number;
  battle: boolean;
  series: Result[];
  event: string;
};

function climb(player: Player, games: Game[]) {
  let tier = 0,
    points = 0,
    wins = 0,
    run = 0,
    best = 0;
  let series: Result[] = [];
  const steps: Step[] = [];
  for (const game of games) {
    if (!members(game).some((p) => p.steam64_id === player.steamId)) continue;
    const [a, b] = game.teamScore!;
    const result = a > b ? "W" : a === b ? "D" : "L";
    if (result === "W") wins++;
    run = result === "W" ? run + 1 : 0;
    best = Math.max(best, run);
    let event: string;
    const battle = points === threshold && tier < divisions.length - 1;
    if (battle) {
      if (result !== "D") series = [...series, result];
      if (series.filter((r) => r === "W").length === 2) {
        tier++;
        points = 0;
        series = [];
        event = "Promoted to " + divisions[tier];
      } else if (series.filter((r) => r === "L").length === 2) {
        points = 60;
        series = [];
        event = "Series lost · back to 60 RP";
      } else event = result === "D" ? "Series paused" : "Promotion · " + series.join(" / ");
    } else {
      const before = points;
      points = Math.max(0, points + (result === "W" ? 30 : result === "D" ? 10 : -10));
      if (tier < divisions.length - 1) points = Math.min(threshold, points);
      event =
        points === threshold && tier < divisions.length - 1
          ? "Promotion unlocked"
          : (points >= before ? "+" : "") + (points - before) + " RP";
    }
    steps.push({ game, result, tier, points, battle, series, event });
  }
  return {
    player,
    steps,
    tier,
    points,
    wins,
    best,
    series,
    playoff: points === threshold && tier < divisions.length - 1,
  };
}

export function seasons(games: Game[], now: number) {
  const current = monthOf(now);
  const groups = new Map<string, Game[]>([[current, []]]);
  // TeamHistory has already reconciled archive aliases and live corrections.
  for (const game of games) {
    const time = Date.parse(game.finishedAt);
    const squad = members(game),
      side = squad[0]?.initial_team_number;
    if (
      game.mode !== "matchmaking" ||
      !Number.isFinite(time) ||
      time > now ||
      game.teamScore?.length !== 2 ||
      !game.teamScore.every((v) => Number.isSafeInteger(v) && v >= 0) ||
      game.teamScore[0] + game.teamScore[1] <= 0 ||
      (side !== 2 && side !== 3) ||
      squad.some((p) => p.initial_team_number !== side) ||
      new Set(squad.map((p) => p.steam64_id)).size !== squad.length
    )
      continue;
    const month = monthOf(time);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month)!.push(game);
  }
  return [...groups]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, list]) => {
      list.sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt) || a.key.localeCompare(b.key));
      const rows = players
        .map((p) => climb(p, list))
        .sort(
          (a, b) => Number(!!b.steps.length) - Number(!!a.steps.length) || b.tier - a.tier || b.points - a.points,
        );
      const closed = month !== current;
      const board = rows.map((r) => {
        const rank = r.steps.length ? 1 + rows.findIndex((o) => o.tier === r.tier && o.points === r.points) : 0;
        const trophies = [
          { title: "Hat trick", rule: "Win 3 straight", earned: r.best >= 3 },
          { title: "Vanguard", rule: "Earn a promotion", earned: r.tier > 0 },
          { title: "Double digits", rule: "Win 10 matches", earned: r.wins >= 10 },
          { title: "Crown", rule: "Finish #1 · 5+ games", earned: closed && rank === 1 && r.steps.length >= 5 },
        ];
        return { ...r, rank, trophies };
      });
      return { month, closed, board, list };
    });
}
