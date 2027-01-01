import { groupSessions } from "./sessions.ts";
import { ids, members, mean, performance as replayStats, row } from "./hub.ts";
import { players, type Player } from "./players.ts";
import { formatLeetifyRating as rating, formatMapName } from "./match-format.ts";
import type { ArchivedStatMatch as Game } from "./match-stat-history.ts";

type Field = "leetify_rating" | "dpr" | "total_kills" | "total_hs_kills" | "flashbang_hit_friend" | "flash_assist";
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
export function sessions(games: Game[]) {
  const sorted = games
    .filter((g) => Number.isFinite(Date.parse(g.finishedAt)) && members(g).length)
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt) || b.key.localeCompare(a.key));
  return groupSessions(sorted, (g) => g.finishedAt).map((list) => list.reverse());
}
export const locate = (lists: Game[][], id: string) =>
  lists.findIndex((list) => list.some((g) => ids(g).includes(id)));
export function result(g: Game) {
  const pair = g.teamScore;
  if (pair?.length !== 2 || pair[0] + pair[1] === 0 || !pair.every((n) => Number.isInteger(n) && n >= 0))
    return "?";
  return pair[0] > pair[1] ? "W" : pair[1] > pair[0] ? "L" : "D";
}
export function record(games: Game[]) {
  const tally = { W: 0, L: 0, D: 0, "?": 0 };
  for (const game of games) tally[result(game)]++;
  return [tally.W + "W", tally.L + "L", tally.D ? tally.D + "D" : "", tally["?"] ? tally["?"] + " pending" : ""]
    .filter(Boolean)
    .join(" · ");
}
function storyline(games: Game[]) {
  const last = games.at(-1)!;
  const final = result(last);
  if (final === "?") return "Waiting for the final score on " + formatMapName(last.map) + ".";
  const finish = last.teamScore!.join("–") + " on " + formatMapName(last.map);
  let streak = 0;
  for (let i = games.length - 1; i >= 0 && result(games[i]) === final; i--) streak++;
  if (final === "W" && streak >= 2) {
    const opening =
      streak === games.length - 1 && result(games[0]) === "L"
        ? "After losing " + games[0].teamScore!.join("–") + " on " + formatMapName(games[0].map) + ", Nupix"
        : "Nupix";
    return opening + " closed with " + streak + " straight wins, finishing " + finish + ".";
  }
  return (
    "Nupix " +
    (final === "W" ? "won" : final === "L" ? "lost" : "drew") +
    (games.length > 1 ? " the final game" : "") +
    " " +
    finish +
    "."
  );
}
const tied = (a: number, b: number) => Math.abs(a - b) < 1e-12;
type Award = { title: string; winners: Player[]; detail: string };
export function report(games: Game[], index: Parameters<typeof replayStats>[2]) {
  const table = players
    .flatMap((player) => {
      const id = player.steamId;
      const played = games.filter((g) => row(g, id));
      if (!played.length) return [];
      const values = (key: Field) =>
        played.flatMap((g) => {
          const n = row(g, id)?.[key];
          return finite(n) && (n >= 0 || key === "leetify_rating") ? [n] : [];
        });
      const total = (key: Field) => {
        const v = values(key);
        return v.length ? v.reduce((a, b) => a + b, 0) : undefined;
      };
      const ratings = values("leetify_rating");
      const demo = replayStats(played, id, index);
      return [
        {
          player,
          played,
          ratings,
          avg: mean(ratings),
          adr: mean(values("dpr")),
          kills: total("total_kills"),
          heads: total("total_hs_kills"),
          friendly: total("flashbang_hit_friend"),
          assists: total("flash_assist"),
          openings: demo.demos.length ? demo.losses : undefined,
          demos: demo.demos.length,
          clutches: demo.demos.length ? demo.clutches : undefined,
        },
      ];
    })
    .sort((a, b) => (b.avg ?? -Infinity) - (a.avg ?? -Infinity));
  const awards: Award[] = [];
  const minimum = Math.ceil(games.length / 2);
  function best(
    title: string,
    score: (r: (typeof table)[number]) => number | undefined,
    format: (n: number) => string,
    positive = true,
  ) {
    const pool = table.flatMap((r) => {
      const n = score(r);
      return finite(n) && (!positive || n > 0) ? [{ player: r.player, n }] : [];
    });
    if (!pool.length) return;
    const high = Math.max(...pool.map((p) => p.n));
    awards.push({
      title,
      winners: pool.filter((p) => tied(p.n, high)).map((p) => p.player),
      detail: format(high),
    });
  }
  best(
    "Session MVP",
    (p) => (p.ratings.length >= minimum ? p.avg : undefined),
    (n) => rating(n) + " avg Leetify",
    false,
  );
  best(
    "Sharpest aim",
    (p) => p.heads,
    (n) => n + " headshot kills",
  );
  best(
    "Reliable rifle",
    (p) => (p.ratings.length >= Math.max(2, minimum) ? Math.min(...p.ratings) : undefined),
    (n) => rating(n) + " lowest rating",
    false,
  );
  best(
    "Clutch king",
    (p) => p.clutches,
    (n) => n + " clutch wins",
  );
  best(
    "Flash support",
    (p) => p.assists,
    (n) => n + " flash assists",
  );
  best(
    "First to fall",
    (p) => p.openings,
    (n) => n + " opening deaths",
  );
  best(
    "Friendly fireflies",
    (p) => p.friendly,
    (n) => n + " teammate flash hits",
  );
  best(
    "Biggest climb",
    (p) => (p.ratings.length >= 2 ? p.ratings.at(-1)! - p.ratings[0] : undefined),
    (n) => rating(n) + " first to last rated game",
  );
  const pairs = table
    .flatMap((a, i) =>
      table.slice(i + 1).flatMap((b) => {
        const shared = games.flatMap((g) => {
          const x = row(g, a.player.steamId),
            y = row(g, b.player.steamId);
          if (
            !x ||
            !y ||
            ![2, 3].includes(x.initial_team_number) ||
            x.initial_team_number !== y.initial_team_number ||
            !finite(x.leetify_rating) ||
            !finite(y.leetify_rating)
          )
            return [];
          return [(x.leetify_rating + y.leetify_rating) / 2];
        });
        return shared.length >= Math.max(2, minimum)
          ? [{ a: a.player, b: b.player, avg: mean(shared)!, n: shared.length }]
          : [];
      }),
    )
    .sort((a, b) => b.avg - a.avg);
  const duos = pairs.filter((p) => tied(p.avg, pairs[0].avg));
  const margin = games.reduce((n, g) => (result(g) === "?" ? n : n + g.teamScore![0] - g.teamScore![1]), 0);
  const span = Math.floor((Date.parse(games.at(-1)!.finishedAt) - Date.parse(games[0].finishedAt)) / 60000);
  return { story: storyline(games), games, table, awards, minimum, duos, margin, span, record: record(games) };
}
export function summary(r: ReturnType<typeof report>, date: string, url: string, partial: boolean) {
  const maps = r.games
    .map((g) => formatMapName(g.map) + " " + (result(g) === "?" ? "pending" : g.teamScore!.join("–")))
    .join(" → ");
  const duo = r.duos[0];
  return [
    "**Nupix · " + date + "**" + (partial ? " · Partial history" : ""),
    r.games.length + (r.games.length === 1 ? " game · " : " games · ") + r.record,
    r.story,
    maps.slice(0, 450),
    ...r.awards.map((a) => a.title + " · " + a.winners.map((p) => p.name).join(" + ") + " · " + a.detail),
    duo && r.duos.length === 1 ? "Top duo · " + duo.a.name + " + " + duo.b.name + " · " + rating(duo.avg) : "",
    url,
  ]
    .filter(Boolean)
    .join("\n")
    .replaceAll("@", "@\u200b");
}
