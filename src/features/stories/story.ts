import type { ArchivedStatMatch } from "../../data/match-stat-history.ts";
import { players } from "../../data/players.ts";

const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;

export function storyFor(games: ArchivedStatMatch[], id: string) {
  const seen = new Set<string>();
  const appearances = games
    .flatMap((game) => {
      const line = game.stats.find((s) => s.steam64_id === id);
      if (!line || !Number.isFinite(Date.parse(game.finishedAt)) || seen.has(game.key)) return [];
      seen.add(game.key);
      return [{ game, line }];
    })
    .sort((a, b) => Date.parse(b.game.finishedAt) - Date.parse(a.game.finishedAt));
  const latest = appearances.at(0);
  if (!latest) return;
  const field = valid(latest.line.dpr) ? "dpr" : "total_kills";
  const unit = field === "dpr" ? "ADR" : "kills";
  const samples = appearances.filter((a) => a.game.mode === latest.game.mode);
  const series = samples.flatMap(({ line, game }) => {
    const value = line[field];
    return valid(value) ? [{ value, game }] : [];
  });
  const current = latest.line[field];
  const previous = series
    .filter((s) => Date.parse(s.game.finishedAt) < Date.parse(latest.game.finishedAt))
    .slice(0, 5);
  const average = previous.length ? previous.reduce((sum, s) => sum + s.value, 0) / previous.length : undefined;
  const delta = valid(current) && average !== undefined ? Math.round((current - average) * 10) / 10 : undefined;
  const rivals = players
    .filter((p) => p.steamId !== id)
    .flatMap((player) => {
      const rounds = samples
        .flatMap(({ game, line }) => {
          const other = game.stats.find((s) => s.steam64_id === player.steamId);
          if (!valid(line.total_kills) || !valid(other?.total_kills)) return [];
          return [{ game, margin: line.total_kills - other.total_kills }];
        })
        .slice(0, 10);
      if (!rounds.length) return [];
      const ahead = rounds.filter((r) => r.margin > 0).length,
        behind = rounds.filter((r) => r.margin < 0).length;
      return [{ player, rounds, ahead, behind, tied: rounds.length - ahead - behind }];
    })
    .sort(
      (a, b) => b.rounds.length - a.rounds.length || Math.abs(a.ahead - a.behind) - Math.abs(b.ahead - b.behind),
    );
  return {
    tip: nextRound(latest.line),
    latest: latest.game,
    unit,
    current: valid(current) ? current : undefined,
    previous,
    average,
    delta,
    rivals,
  };
}

type Evidence = {
  utility_on_death_avg?: number | null;
  flash_assist?: number | null;
  trade_kill_attempts?: number | null;
  trade_kill_opportunities?: number | null;
  trade_kills_succeed?: number | null;
};
export function nextRound(line: Evidence) {
  const {
    utility_on_death_avg: cash,
    flash_assist: flash,
    trade_kill_attempts: attempts,
    trade_kill_opportunities: chances,
    trade_kills_succeed: trades,
  } = line;
  if (valid(chances) && valid(attempts) && chances >= 3 && attempts * 2 < chances)
    return (
      "Attempted " + attempts + " of " + chances + " trades. Follow the entry close enough to swing on contact."
    );
  if (valid(cash) && cash >= 300)
    return (
      "$" +
      Math.round(cash) +
      " in unused grenades per death. Plan an early smoke or flash before taking the first duel."
    );
  if (valid(flash) && flash >= 2)
    return flash + " flash assists. Call the timing and repeat that setup with your entry.";
  if (valid(trades) && trades >= 2)
    return trades + " trade kills. Pair up again and keep the same spacing behind the entry.";
  if (flash === 0) return "No flash assists. Try a pop flash for a teammate and call the swing.";
}
