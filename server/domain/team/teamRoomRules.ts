import { playerIds, teamAdminSteamId } from "../../../shared/players.ts";

const entryKinds = ["post", "save", "vote", "plan", "pick"] as const;

export interface RoomEntry {
  kind: (typeof entryKinds)[number];
  ref: string;
  body: string;
}

export function isRosterAccount(id: string): boolean {
  return playerIds.has(id);
}

export function roomAccess(id: string | null) {
  return id && isRosterAccount(id) ? { id, admin: id === teamAdminSteamId } : null;
}

export function validPrediction(body: string): boolean {
  let answers: unknown;
  try {
    answers = JSON.parse(body);
  } catch {
    return false;
  }
  return (
    Array.isArray(answers) &&
    answers.length === 6 &&
    answers.every((answer) => typeof answer === "string") &&
    [0, 5].every((i) => ["true", "false"].includes(answers[i])) &&
    [1, 2, 4].every((i) => isRosterAccount(answers[i])) &&
    /^([1-9]|[1-5][0-9]|60)$/.test(answers[3])
  );
}

export function roomEntry(
  input: { kind?: unknown; ref?: unknown; body?: unknown },
  today: string,
): RoomEntry | null {
  const kind = entryKinds.find((candidate) => candidate === input.kind);
  const { ref, body } = input;
  if (
    !kind ||
    typeof ref !== "string" ||
    !ref ||
    ref.length > 300 ||
    typeof body !== "string" ||
    !body.trim() ||
    body.length > (kind === "plan" ? 12000 : 500)
  ) {
    return null;
  }
  if (kind === "pick" && (ref !== today || !validPrediction(body))) return null;
  return { kind, ref, body };
}
