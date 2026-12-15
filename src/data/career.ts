import type { ArchivedStatMatch as Game } from "./match-stat-history.ts";
import type { ReviewRound } from "./match-review.ts";
import { row, won, mean } from "./hub.ts";
import { players } from "./players.ts";

export function story(rounds: ReviewRound[]) {
  if (!rounds.length || rounds.some((r) => !r.winner)) return;
  let run = 0,
    longest = 0,
    end = 0,
    margin = 0,
    low = 0,
    high = 0;
  for (const r of rounds) {
    const win = r.winner === "main";
    margin += win ? 1 : -1;
    low = Math.min(low, margin);
    high = Math.max(high, margin);
    run = win ? run + 1 : 0;
    if (run > longest) {
      end = r.number;
      longest = run;
    }
  }
  const late = rounds.slice(-5);
  return {
    title:
      margin > 0 && low <= -3
        ? "Back from " + -low + " rounds down"
        : margin < 0 && high >= 3
          ? "A " + high + "-round lead slipped away"
          : Math.abs(margin) <= 2
            ? "Down to the wire"
            : margin > 0
              ? "In control"
              : "Under pressure",
    longest,
    end,
    finish: late.filter((r) => r.winner === "main").length,
    count: late.length,
  };
}

export function veto(games: Game[], team: string[], maps: string[]) {
  return maps
    .map((map) => {
      const samples = games
        .filter((g) => g.map === map && g.teamScore)
        .flatMap((g) => {
          const chosen = team.flatMap((id) => {
            const p = row(g, id);
            return p ? [p] : [];
          });
          if (
            chosen.length < 2 ||
            !chosen[0].initial_team_number ||
            chosen.some((p) => p.initial_team_number !== chosen[0].initial_team_number)
          )
            return [];
          return [{ g, size: chosen.length }];
        })
        .sort((a, b) => b.g.finishedAt.localeCompare(a.g.finishedAt))
        .slice(0, 20);
      let wins = 2,
        total = 4;
      samples.forEach(({ g, size }, i) => {
        const weight = (size / 5) ** 2 * (i < 5 ? 1.5 : 1);
        total += weight;
        if (won(g)) wins += weight;
      });
      return { map, score: wins / total, n: samples.length, full: samples.filter((s) => s.size === 5).length };
    })
    .sort((a, b) => b.score - a.score);
}
export function form(games: Game[], id: string) {
  const played = games.filter((g) => row(g, id)).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
  const ratings = played.flatMap((g) => {
    const v = row(g, id)?.leetify_rating;
    return v == null ? [] : [{ g, v: v * 100 }];
  });
  const avg = mean(ratings.map((x) => x.v));
  let run = 0,
    streak = 0;
  for (const g of played) {
    run = won(g) ? run + 1 : 0;
    streak = Math.max(run, streak);
  }
  const delta =
    ratings.length >= 10
      ? mean(ratings.slice(0, 5).map((x) => x.v))! - mean(ratings.slice(5, 10).map((x) => x.v))!
      : undefined;
  return {
    played,
    ratings,
    avg,
    streak,
    delta,
    spread: ratings.length >= 5 ? Math.sqrt(mean(ratings.map((x) => (x.v - avg!) ** 2))!) : undefined,
  };
}

export function rosterForm(games: Game[]) {
  return players.map((p) => ({ ...p, ...form(games, p.steamId) })).filter((player) => player.played.length);
}

export function estimate(ct: number, t: number, planted: boolean, gearGap = 0) {
  if (!ct && !t) return;
  if (!ct) return 0;
  if (!t && !planted) return 100;
  return Math.round(100 / (1 + Math.exp(-(0.78 * (ct - t) + 0.14 * gearGap - (planted ? 1.05 : 0)))));
}
