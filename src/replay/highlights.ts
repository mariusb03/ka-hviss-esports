import type { Duel, Round } from "./review";

export type Highlight = {
  round: number;
  name: string;
  attackerId: string;
  side: Duel["attacker"]["side"];
  kills: number;
  startMs: number;
  endMs: number;
  momentMs: number;
  weapons: string[];
};

function highlight(round: number, kills: Duel[]): Highlight {
  const first = kills[0];
  const last = kills[kills.length - 1];
  return {
    round, name: first.attacker.name, attackerId: first.attacker.id, side: first.attacker.side, kills: kills.length,
    startMs: Math.max(0, Math.floor(first.seconds * 1000) - 3500),
    endMs: Math.ceil(last.seconds * 1000) + 2800,
    momentMs: Math.round(first.seconds * 1000),
    weapons: [...new Set(kills.map(duel => duel.weapon).filter(Boolean))],
  };
}

function collectHighlights(rounds: Round[], eligible?: ReadonlySet<string>) {
  const multikills: Highlight[] = [];
  const openers: Highlight[] = [];
  for (const round of rounds) {
    const duels = eligible ? round.duels.filter(duel => eligible.has(duel.attacker.id)) : round.duels;
    if (duels[0]) openers.push(highlight(round.number, [duels[0]]));
    const streaks = new Map<string, Duel[]>();
    for (const duel of duels) {
      const previous = streaks.get(duel.attacker.id) ?? [];
      const last = previous.at(-1);
      if (last && duel.seconds - last.seconds <= 12 && duel.seconds - previous[0].seconds <= 24) {
        previous.push(duel);
      } else {
        if (previous.length >= 2) multikills.push(highlight(round.number, previous));
        streaks.set(duel.attacker.id, [duel]);
      }
    }
    for (const streak of streaks.values()) {
      if (streak.length >= 2) multikills.push(highlight(round.number, streak));
    }
  }
  return { multikills, openers };
}

export function findHighlights(rounds: Round[]) {
  const { multikills, openers } = collectHighlights(rounds);
  return multikills.length
    ? multikills.sort((a, b) => b.kills - a.kills || a.round - b.round || a.momentMs - b.momentMs).slice(0, 8)
    : openers.slice(0, 6);
}

export function findRecordingHighlights(rounds: Round[], roster: ReadonlySet<string>) {
  const { multikills, openers } = collectHighlights(rounds, roster);
  multikills.sort((a, b) => b.kills - a.kills || (a.endMs - a.momentMs) - (b.endMs - b.momentMs) || a.round - b.round);

  const byRound = new Map<number, Highlight>();
  for (const clip of [...multikills, ...openers]) {
    if (!byRound.has(clip.round)) byRound.set(clip.round, clip);
    if (byRound.size === 3) break;
  }
  return [...byRound.values()];
}
