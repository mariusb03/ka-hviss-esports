import { groups, won, ids, members, mean, row } from "../../data/hub.ts";
import { players, type Player } from "../../data/players.ts";
import type { ArchivedStatMatch as Game } from "../../data/match-stat-history.ts";
import type { ReviewRound } from "../../data/match-review.ts";
import type { CompetitionPlayer } from "../../replay/competition.ts";
import { lookupReplayRow } from "../../data/extra-match-stats.ts";
type Mark = { player?: Player; game: Game; value: number };
type Rounds = Readonly<Record<string, { results: readonly ReviewRound[] } | undefined>>;
type Demos = Readonly<Record<string, readonly CompetitionPlayer[] | undefined>>;
export function comeback(g: Game, rounds: Rounds) {
  const score = g.teamScore;
  if (!score || score[0] <= score[1]) return;
  const list = ids(g)
    .map((k) => rounds[k]?.results)
    .find(Boolean);
  if (!list || list.length !== score[0] + score[1]) return;
  let wins = 0,
    gap = 0;
  for (const [i, r] of list.entries()) {
    if (!r.winner || r.number !== i + 1) return;
    if (r.winner === "main") wins++;
    gap = Math.max(gap, i + 1 - 2 * wins);
  }
  return wins === score[0] && gap > 0 ? gap : undefined;
}
export function milestones(games: Game[], rounds: Rounds, demos: Demos) {
  const titles = new Map<string, Mark[]>();
  function add(title: string, game: Game, value?: number | null, player?: Player) {
    if (value == null || !Number.isFinite(value) || (value <= 0 && title !== "Peak rating")) return;
    const list = titles.get(title) ?? [];
    // A match is one event. A higher mark replaces provisional leaders in that same match.
    while (list.at(-1)?.game.key === game.key && list.at(-1)!.value < value) list.pop();
    if (
      !list.length ||
      value > list.at(-1)!.value ||
      (value === list.at(-1)!.value && list.at(-1)!.game.key === game.key)
    )
      list.push({ game, value, player });
    titles.set(title, list);
  }
  const sorted = games
    .filter((g) => Number.isFinite(Date.parse(g.finishedAt)))
    .sort((a, b) => Date.parse(a.finishedAt) - Date.parse(b.finishedAt));
  let streak = 0;
  for (const game of sorted) {
    const demo = ids(game)
      .map((k) => demos[k])
      .find(Boolean);
    const squad = members(game);
    if (
      squad.length &&
      squad.every((p) => p.initial_team_number === squad[0].initial_team_number) &&
      [2, 3].includes(squad[0].initial_team_number)
    ) {
      add("Comeback · rounds down", game, comeback(game, rounds));
      streak = won(game) ? streak + 1 : 0;
      if (streak > 0) add("Winning streak", game, streak);
    } else streak = 0;
    for (const p of squad) {
      const player = players.find((v) => v.steamId === p.steam64_id)!;
      add("Peak rating", game, p.leetify_rating, player);
      add("Eliminations", game, p.total_kills, player);
      add("Flash assists", game, p.flash_assist, player);
      add("Friendly flashes", game, p.flashbang_hit_friend, player);
      add("Clutches in one game", game, demo && lookupReplayRow(p, demo)?.clutchWins, player);
    }
  }
  return Array.from(titles, ([title, list]) => ({
    title,
    current: list.filter((v) => v.value === list.at(-1)!.value),
    past: list.filter((v) => v.value !== list.at(-1)!.value).reverse(),
  }));
}
export function eras(games: Game[], id: string) {
  const rated = games
    .flatMap((game) => {
      const p = row(game, id);
      return p &&
        p.leetify_rating != null &&
        Number.isFinite(p.leetify_rating) &&
        Number.isFinite(Date.parse(game.finishedAt))
        ? [{ game, p, rating: p.leetify_rating }]
        : [];
    })
    .sort((a, b) => Date.parse(a.game.finishedAt) - Date.parse(b.game.finishedAt));
  const windows = rated.slice(4).map((_, i) => {
    const block = rated.slice(i, i + 5);
    const stat = (field: "dpr" | "flash_assist" | "trade_kills_succeed") => {
      const values = block.flatMap((v) => v.p[field] ?? []);
      return values.length === 5 ? mean(values) : undefined;
    };
    return {
      first: block[0].game,
      last: block[4].game,
      rating: mean(block.map((v) => v.rating))!,
      adr: stat("dpr"),
      flash: stat("flash_assist"),
      trades: stat("trade_kills_succeed"),
    };
  });
  const prime = windows.reduce((best, w, i) => (w.rating > windows[best].rating ? i : best), 0);
  return { windows, prime };
}

export function classicLineup(games: Game[]) {
  return groups(
    games.filter((g) => g.teamScore?.some((n) => n > 0)),
    5,
  ).sort((a, b) => b.list.length - a.list.length)[0];
}

// A map upset is contextual to the squad's earlier results. Never infer opponent strength.
export function mapUpset(games: Game[], week: Game[]) {
  return week
    .filter((g) => g.map && won(g))
    .flatMap((game) => {
      const prior = games
        .filter(
          (g) =>
            g.map === game.map &&
            g.mode === game.mode &&
            g.teamScore?.some((n) => n > 0) &&
            Date.parse(g.finishedAt) < Date.parse(game.finishedAt),
        )
        .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
        .slice(0, 10);
      const wins = prior.filter(won).length;
      return prior.length >= 5 && wins / prior.length < 0.4 ? [{ game, wins, n: prior.length }] : [];
    })
    .sort((a, b) => a.wins / a.n - b.wins / b.n)[0];
}
