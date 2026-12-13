export type ReplayPoint = { matchId: string; map: string; round: number; ms: number };
export type ClipRef = { matchId: string; key: string };
export const playSites = ["A", "B", "Mid", "Other"] as const;
export const playKinds = ["Execute", "Retake", "Utility", "Other"] as const;
export type ReplayNote = { kind: "note"; id: string; text: string; point: ReplayPoint };
export type SavedPlay = {
  kind: "play";
  id: string;
  title: string;
  text: string;
  site: (typeof playSites)[number];
  category: (typeof playKinds)[number];
  point: ReplayPoint;
};
export type ClipCollection = { kind: "collection"; id: string; title: string; clips: ClipRef[] };
export type LibraryItem = ReplayNote | SavedPlay | ClipCollection;
export const collectionLimit = 24;
export const titleLimit = 72;
export const noteLimit = 480;

const matchId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const clipKey = /^\d{1,3}-\d{1,9}(?:-\d{1,5})?$/;
const keyLimit = 6500;
const text = (value: unknown, limit: number) =>
  typeof value === "string" && value.length <= limit ? value.trim() : undefined;
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object";
const within = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
const match = (value: unknown): value is string => typeof value === "string" && matchId.test(value);

function readPoint(value: unknown): ReplayPoint | undefined {
  if (
    record(value) &&
    match(value.matchId) &&
    typeof value.map === "string" &&
    /^[a-z0-9_]{1,48}$/.test(value.map) &&
    within(value.round, 1, 999) &&
    within(value.ms, 0, 999_999_999)
  ) {
    return { matchId: value.matchId, map: value.map, round: value.round, ms: value.ms };
  }
}

export function clipRefKey(clip: ClipRef) {
  return `${clip.matchId}/${clip.key}`;
}

export function readLibraryItem(input: unknown): LibraryItem | undefined {
  if (!record(input) || !match(input.id)) return;
  const { kind, id } = input;
  const title = text(input.title, titleLimit);
  if (kind === "collection" && title && Array.isArray(input.clips) && input.clips.length <= collectionLimit) {
    const clips = new Map<string, ClipRef>();
    for (const clip of input.clips as unknown[]) {
      if (!record(clip) || !match(clip.matchId) || typeof clip.key !== "string" || !clipKey.test(clip.key)) return;
      const item = { matchId: clip.matchId, key: clip.key };
      clips.set(clipRefKey(item), item);
    }
    return { kind, id, title, clips: [...clips.values()] };
  }
  const point = readPoint(input.point);
  const body = text(input.text, noteLimit);
  if (!point || body === undefined) return;
  if (kind === "note" && body) return { kind, id, point, text: body };
  const site = playSites.find((site) => site === input.site);
  const category = playKinds.find((category) => category === input.category);
  if (kind === "play" && title && site && category) return { kind, id, title, text: body, site, category, point };
}

export function encodeLibraryItem(item: LibraryItem) {
  const bytes = new TextEncoder().encode(JSON.stringify([1, item]));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export function decodeLibraryItem(value: string | null | undefined) {
  if (!value || value.length > keyLimit || !/^[a-zA-Z0-9_-]+$/.test(value)) return;
  try {
    const payload: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0)),
      ),
    );
    if (Array.isArray(payload) && payload[0] === 1) return readLibraryItem(payload[1]);
  } catch {
    /* A shared link may have been truncated or edited. */
  }
}

export function replayPointLabel(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
