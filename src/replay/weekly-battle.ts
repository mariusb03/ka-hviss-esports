import { compareHighlightQuality } from "./highlight-quality.ts";
import { isReverseClip, highlightClipKey } from "./video-format.ts";
import type { PublishedHighlight } from "./video-library.ts";

export function candidateId(c: PublishedHighlight) {
  return c.matchId + "/" + highlightClipKey(c);
}

// Use the latest represented Monday–Sunday UTC week, even in a quiet month.
export function weeklyCandidates<T extends PublishedHighlight>(library: readonly T[]) {
  const eligible = library.filter((c) => !isReverseClip(c) && Number.isFinite(Date.parse(c.finishedAt ?? "")));
  if (!eligible.length) return [];
  const start = new Date(eligible.reduce((latest, c) => Math.max(latest, Date.parse(c.finishedAt!)), -Infinity));
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const unique = new Map<string, T>();
  for (const clip of eligible.sort(compareHighlightQuality)) {
    const key = candidateId(clip);
    if (Date.parse(clip.finishedAt!) >= start.getTime() && !unique.has(key)) unique.set(key, clip);
  }
  return [...unique.values()];
}

// Keep previously nominated plays available when new uploads move them out of the top five.
export function shortlist<T extends PublishedHighlight>(candidates: readonly T[], votes: Record<string, string>) {
  const nominated = new Set(Object.values(votes));
  return candidates.filter((c, i) => i < 5 || nominated.has(candidateId(c)));
}

export function validVotes(input: unknown, members: readonly string[], candidates: readonly string[]) {
  const valid: Record<string, string> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return valid;
  for (const id of members) {
    const value = (input as Record<string, unknown>)[id];
    if (typeof value === "string" && candidates.includes(value)) valid[id] = value;
  }
  return valid;
}
