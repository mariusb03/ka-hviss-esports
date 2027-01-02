import { readFileSync, readdirSync } from "node:fs";
import { mergeStatHistory } from "../src/data/match-stat-history.ts";
import { seasons } from "../src/features/ranked/ladder.ts";

const root = new URL("../src/data/stat-history/", import.meta.url);
const raw = readdirSync(root)
  .filter((file) => file.endsWith(".json"))
  .flatMap((file) => JSON.parse(readFileSync(new URL(file, root), "utf8")));
const games = mergeStatHistory(raw, []);
import { skill, career } from "../src/features/ranked/progression.ts";
const all = seasons(games, Math.max(...games.map((g) => Date.parse(g.finishedAt))) + 32 * 86400000).filter(
  (s) => s.list.length,
);
console.log(
  games.length,
  all.length,
  all.reduce((n, s) => n + s.list.length, 0),
);
for (const minimum of [3, 5, 10]) {
  let placed = 0,
    active = 0,
    changes = 0,
    months = 0;
  for (const { month, board } of all) {
    const rows = skill(board, minimum).filter((p) => p.score !== null);
    active += board.filter((r) => r.rank).length;
    placed += rows.length;
    if (!rows.length) continue;
    months++;
    const winners = rows.filter((p) => p.score === rows[0].score);
    if (!board.some((r) => r.rank === 1 && winners.some((w) => w.player === r.player))) changes++;
    if (minimum === 5)
      console.log(
        month,
        rows.length,
        winners.map((w) => w.player.name),
        board.filter((r) => r.rank === 1).map((r) => r.player.name),
      );
  }
  console.log({ minimum, placed, active, changes, months });
}
for (const { player } of all[0].board) console.log(player.name, career(all, player.steamId).earned);
