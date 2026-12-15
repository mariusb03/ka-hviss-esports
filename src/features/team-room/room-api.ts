export type RoomEntry = { owner: string; id: string; ref: string; kind: string; body: string; created: string };
export type Room = { enabled: boolean; id?: string; admin?: boolean; items?: RoomEntry[] };
export type EntryDraft = Pick<RoomEntry, "kind" | "body" | "ref">;
export type RoomCommand = EntryDraft | { remove: string };

const endpoint = "/api/team";

export async function loadRoom(signal: AbortSignal): Promise<Room> {
  const response = await fetch(endpoint, { signal });
  const data: Room | null = await response.json();
  return data?.enabled === true ? data : { enabled: false };
}

// Keep the same-origin session and issue a single request for each user action.
export async function mutateRoom(command: RoomCommand): Promise<Room> {
  const body = "remove" in command ? { kind: "", body: "", ref: "", remove: command.remove } : command;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Room mutation failed");
  return response.json();
}
