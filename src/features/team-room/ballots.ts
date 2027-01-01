import type { RoomEntry } from "./room-api.ts";
export function ballots(items: RoomEntry[], kind: string, refs: Set<string>) {
  const latest = new Map<string, RoomEntry>();
  for (const entry of items) {
    if (entry.kind !== "vote" || !entry.ref.startsWith(kind + ":") || !refs.has(entry.ref.slice(kind.length + 1)))
      continue;
    const previous = latest.get(entry.owner);
    if (!previous || entry.created > previous.created) latest.set(entry.owner, entry);
  }
  return [...latest.values()];
}
