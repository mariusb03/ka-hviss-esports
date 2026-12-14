import { matchGroupKey } from "../match/matchIdentity.ts";
import type { Match } from "../match/matchTypes.ts";

const MIN_HISTORY = 5;
const MAX_HISTORY = 20;

export type PersonalForm = { delta: number; matches: number };

export function buildPersonalForm(matches: Match[], steamId: string) {
  const historyByMode = new Map<string, number[]>();
  const form = new Map<string, PersonalForm>();
  const seen = new Set<string>();
  const ordered = matches
    .filter((match) => Number.isFinite(Date.parse(match.finished_at)))
    .sort((a, b) => Date.parse(a.finished_at) - Date.parse(b.finished_at));

  for (const match of ordered) {
    const key = matchGroupKey(match);
    // The first dated copy claims the key even if its score is missing.
    if (seen.has(key)) continue;
    seen.add(key);

    const score = match.stats.find((player) => player.steam64_id === steamId)?.leetify_rating;
    if (typeof score !== "number" || !Number.isFinite(score)) continue;

    const history = historyByMode.get(match.data_source) ?? [];
    if (history.length >= MIN_HISTORY) {
      const average = history.reduce((sum, rating) => sum + rating, 0) / history.length;
      const delta = score - average;
      if (Number.isFinite(delta)) form.set(key, { delta, matches: history.length });
    }
    history.push(score);
    if (history.length > MAX_HISTORY) history.shift();
    historyByMode.set(match.data_source, history);
  }
  return form;
}
