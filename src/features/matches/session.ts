import { uniquePlayerRows } from "../../../shared/players.ts";
import { matchTeams, teamPlayers, rosterIds, type TeamMatch } from "../../data/team-match.ts";
import type { ReviewRound } from "../../data/match-review.ts";

// Keep consecutive games together across midnight. Group before filtering so hidden
// games cannot create artificial gaps or join unrelated sessions.
export function sessionHeaders(matches: TeamMatch[], visible: TeamMatch[]) {
  const shown = new Set(visible.map((m) => m.id));
  const groups: TeamMatch[][] = [];
  let previous = NaN;
  for (const game of matches) {
    const time = Date.parse(game.finished_at);
    const gap = previous - time;
    if (!(gap >= 0 && gap <= 120 * 60000)) groups.push([]);
    if (shown.has(game.id)) groups[groups.length - 1].push(game);
    previous = time;
  }
  return new Map(
    groups
      .filter((group) => group.length)
      .map((group) => {
        const record = { Win: 0, Loss: 0, Draw: 0, Unknown: 0 };
        let margin = 0;
        for (const game of group) {
          const { main, opponent, outcome } = matchTeams(game);
          record[outcome]++;
          if (main && opponent) margin += main.score - opponent.score;
        }
        return [group[0].id, { record, margin, count: group.length }];
      }),
  );
}

export function squadLeaders(match: TeamMatch) {
  const { main } = matchTeams(match);
  if (!main) return [];
  const squad = teamPlayers({ ...match, stats: uniquePlayerRows(match.stats) }, main.team_number).filter((p) =>
    rosterIds.has(p.steam64_id),
  );
  const best = squad[0]?.leetify_rating;
  if (squad.length < 2 || best == null || squad.some((p) => !Number.isFinite(p.leetify_rating))) return [];
  return squad.filter((p) => p.leetify_rating === best);
}

export function momentum(match: TeamMatch, rounds: readonly ReviewRound[]) {
  const { main, opponent } = matchTeams(match);
  if (!main || !opponent || !rounds.length || rounds.length !== main.score + opponent.score) return;
  let wins = 0,
    losses = 0,
    streak = 0,
    longest = 0,
    end = 0;
  const steps = [];
  for (const round of rounds) {
    if (!round.winner || round.number !== steps.length + 1) return;
    const won = round.winner === "main";
    if (won) wins++;
    else losses++;
    streak = round.winner === steps.at(-1)?.winner ? streak + 1 : 1;
    if (streak > longest) {
      longest = streak;
      end = round.number;
    }
    steps.push({ ...round, won, score: wins + "–" + losses });
  }
  if (wins !== main.score || losses !== opponent.score) return;
  return { steps, longest, end };
}
