import { mutateRoom, type Room, type RoomCommand, type RoomEntry } from "./room-api.ts";
import { savePracticeEntry } from "./room-storage.ts";

export async function saveRoomChange(
  room: Room | undefined,
  local: RoomEntry[],
  player: string,
  command: RoomCommand,
): Promise<{ room: Room } | { local: RoomEntry[] }> {
  if (room?.id) return { room: await mutateRoom(command) };
  if ("remove" in command) throw new Error("A room session is required to remove a room entry");
  return { local: savePracticeEntry(local, player, command, new Date().toISOString()) };
}
