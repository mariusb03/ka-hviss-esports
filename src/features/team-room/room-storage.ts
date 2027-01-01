import type { EntryDraft, RoomEntry } from "./room-api.ts";

const keys = {
  predictions: "nupix:predictions",
  favorites: "nupix:favorite-clips",
  plans: "nupix:plans-v1",
  seen: "nupix:room-seen",
};

type RoomStorage = Pick<Storage, "getItem" | "setItem">;

function readList(key: string, storage?: RoomStorage): unknown[] {
  try {
    const data: unknown = JSON.parse((storage ?? localStorage).getItem(key) ?? "[]");
    if (Array.isArray(data)) return data;
  } catch {
    /* device only */
  }
  return [];
}

export function isRoomEntry(value: unknown): value is RoomEntry {
  return (
    value != null &&
    typeof value === "object" &&
    ["owner", "id", "ref", "kind", "body", "created"].every(
      (key) => typeof (value as Record<string, unknown>)[key] === "string",
    )
  );
}

export function readPracticeEntries(storage?: RoomStorage) {
  return readList(keys.predictions, storage).filter(isRoomEntry);
}

export function savePracticeEntry(
  entries: RoomEntry[],
  owner: string,
  draft: EntryDraft,
  created: string,
  storage?: RoomStorage,
) {
  const { kind, body, ref } = draft;
  const next = [{ owner, id: ref, ref, kind, body, created }, ...entries];
  (storage ?? localStorage).setItem(keys.predictions, JSON.stringify(next));
  return next;
}

export const readDevicePlans = () => readList(keys.plans);
export const readDeviceFavorites = () => readList(keys.favorites).filter((id) => typeof id === "string");

export function restoreDeviceFavorites(saved: string[], items: RoomEntry[]) {
  localStorage.setItem(
    keys.favorites,
    JSON.stringify([
      ...new Set([...saved, ...items.filter((item) => item.kind === "save").map((item) => item.ref)]),
    ]),
  );
}

export function readSeenStamp() {
  try {
    return localStorage.getItem(keys.seen) ?? "";
  } catch {
    return "";
  }
}

export function storeSeenStamp(stamp: string) {
  try {
    localStorage.setItem(keys.seen, stamp);
  } catch {
    /* keep the in-memory stamp */
  }
}

const ballotKey = "nupix:practice-ballots-v1";
export function readPracticeVotes(storage?: RoomStorage) {
  return readList(ballotKey, storage)
    .filter(isRoomEntry)
    .filter((i) => i.kind === "vote");
}
export function writePracticeVote(
  owner: string,
  ref: string,
  body: string | undefined,
  storage: RoomStorage = localStorage,
) {
  const saved = JSON.parse(storage.getItem(ballotKey) ?? "[]");
  if (!Array.isArray(saved) || !saved.every(isRoomEntry)) throw new Error("Unreadable ballots");
  const next: RoomEntry[] = saved.filter((i) => i.owner !== owner || i.ref !== ref);
  if (body) next.unshift({ owner, kind: "vote", ref, id: ref, body, created: new Date().toISOString() });
  storage.setItem(ballotKey, JSON.stringify(next));
  return next;
}
