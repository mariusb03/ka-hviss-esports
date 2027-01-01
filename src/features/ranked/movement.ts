import { ids } from "../../data/hub.ts";
import type { Player } from "../../data/players.ts";
import { seasons } from "./ladder.ts";
type Season = ReturnType<typeof seasons>[number];
type Step = Season["board"][number]["steps"][number];
const compare = (a: Step, b: Step) => a.tier - b.tier || a.points - b.points;

// Apply each result atomically. A teammate who played the same match moves at the same time.
export function* timeline(season: Season, id: string) {
  const states = season.board.map((r) => ({
    player: r.player,
    steps: r.steps,
    index: 0,
    current: undefined as Step | undefined,
  }));
  const me = states.find((r) => r.player.steamId === id);
  if (!me) return;
  const place = (s?: Step) => (s ? 1 + states.filter((r) => r.current && compare(r.current, s) > 0).length : 0);

  for (const game of season.list) {
    const before = me.current;
    const prior = place(before);
    const rivals = states.map((r) => r.current);
    for (const r of states) {
      const next = r.steps[r.index];
      if (next?.game === game) {
        r.current = next;
        r.index++;
      }
    }
    const after = me.current;
    if (!after) continue;
    const rank = place(after);
    const passed: Player[] = [],
      lost: Player[] = [];
    if (before)
      states.forEach(({ current, player }, i) => {
        const old = rivals[i];
        if (!old || !current || player === me.player) return;
        const was = compare(before, old),
          now = compare(after, current);
        if (was <= 0 && now > 0) passed.push(player);
        if (was >= 0 && now < 0) lost.push(player);
      });
    if (after !== before || passed.length || lost.length || rank !== prior)
      yield { before, after, prior, rank, passed, lost, game };
  }
}
export function movement(season: Season, id: string, match?: string) {
  const alerts = [];
  for (const step of timeline(season, id)) {
    if (match && ids(step.game).includes(match) && step.after !== step.before) return step;
    if (!match && step.lost.length && step.rank > step.prior) alerts.push(step);
  }
  const current = season.board.find((r) => r.player.steamId === id);
  if (!current?.rank) return;
  for (const alert of alerts.reverse()) {
    const lost = alert.lost.filter((p) =>
      season.board.some((r) => r.player === p && r.rank > 0 && r.rank < current.rank),
    );
    if (lost.length && current.rank > alert.prior) return { ...alert, lost };
  }
}

export function recapChanges(games: Parameters<typeof seasons>[0], match: string, now: number) {
  const season = seasons(games, now).find((s) => s.list.some((g) => ids(g).includes(match)));
  const events = new Map<string, string>();
  if (season)
    for (const { player, steps } of season.board) {
      const step = steps.find((s) => ids(s.game).includes(match));
      if (step) events.set(player.steamId, step.event);
    }
  return events;
}
