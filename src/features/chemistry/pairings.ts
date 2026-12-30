import { groups, ids, mean, members, row, won } from "../../data/hub.ts";
import { lookupReplayRow } from "../../data/extra-match-stats.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import type { CompetitionPlayer } from "../../replay/competition.ts";
import { normalizeDemoName } from "../../replay/review.ts";
type Index = Readonly<Record<string, readonly CompetitionPlayer[] | undefined>>;

// Scores are stored from the roster's perspective. Keep both cohorts on a known, common side.
export function scoredTeam(g: Game) {
  const team = members(g);
  const side = team[0]?.initial_team_number;
  return (
    !!g.teamScore &&
    (side === 2 || side === 3) &&
    team.every((p) => p.initial_team_number === side) &&
    new Set(team.map((p) => p.steam64_id)).size === team.length
  );
}
function sample(list: Game[], id: string, key: "leetify_rating" | "dpr" | "wins") {
  if (key === "wins")
    return { n: list.length, value: list.length ? (list.filter(won).length * 100) / list.length : undefined };
  const values = list.flatMap((g) => {
    const v = row(g, id)?.[key];
    return v != null && Number.isFinite(v) ? [v * (key === "leetify_rating" ? 100 : 1)] : [];
  });
  return { value: mean(values), n: values.length };
}
function partnerStats(games: Game[], together: Game[], id: string, partner: string) {
  const apart = games.filter((g) => row(g, id) && !row(g, partner));
  function compare(key: "leetify_rating" | "dpr" | "wins") {
    const a = sample(together, id, key),
      b = sample(apart, id, key);
    return { together: a, apart: b, delta: a.value != null && b.value != null ? a.value - b.value : undefined };
  }
  return { wins: compare("wins"), rating: compare("leetify_rating"), adr: compare("dpr") };
}
export function tradeRecord(games: Game[], id: string, partner: string, index: Index) {
  let chances = 0,
    trades = 0,
    demos = 0;
  for (const g of games) {
    const a = row(g, id),
      b = row(g, partner);
    if (!a || !b || !a.initial_team_number || a.initial_team_number !== b.initial_team_number) continue;
    const key = ids(g).find((k) => index[k]);
    if (!key) continue;
    const actor = lookupReplayRow(a, index[key]),
      victim = lookupReplayRow(b, index[key]);
    if (!actor || !victim || actor === victim || !actor.exchanges) continue;
    const records = actor.exchanges.filter((e) => normalizeDemoName(e.victim) === normalizeDemoName(victim.name));
    if (!records.length) continue;
    demos++;
    for (const e of records) {
      trades += e.avenged;
      chances += e.chances;
    }
  }
  return { chances, trades, demos };
}
export function pairings(games: Game[], index: Index) {
  const scored = games.filter(scoredTeam);
  const pairs = groups(scored, 2).map((group) => {
    const [a, b] = group.key.split("/");
    const ab = tradeRecord(group.list, a, b, index),
      ba = tradeRecord(group.list, b, a, index);
    const trades = ab.trades + ba.trades,
      chances = ab.chances + ba.chances;
    const wins = group.list.filter(won).length,
      draws = group.list.filter((g) => g.teamScore![0] === g.teamScore![1]).length;
    return { ...group, a, b, ab, ba, trades, chances, wins, draws, losses: group.list.length - wins - draws };
  });
  const ranked = pairs.filter((p) => p.list.length >= 5);
  const cover = ranked
    .filter((p) => p.chances >= 20)
    .sort((a, b) => b.trades / b.chances - a.trades / a.chances || b.chances - a.chances)[0];
  return {
    scored,
    pairs,
    ranked,
    best: ranked[0],
    lowest: ranked.at(-1)?.score === ranked[0]?.score ? undefined : ranked.at(-1),
    cover,
  };
}
export function changes(games: Game[], together: Game[], a: string, b: string) {
  return [partnerStats(games, together, a, b), partnerStats(games, together, b, a)];
}
