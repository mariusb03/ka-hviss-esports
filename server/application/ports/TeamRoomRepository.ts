import type { RoomEntry } from "../../domain/team/teamRoomRules.ts";

export type RoomDeletion = { scope: "owner"; owner: string } | { scope: "moderator" };

export interface TeamRoomRepository {
  listVisible(viewer: string): Promise<unknown>;
  create(owner: string, entry: RoomEntry): Promise<void>;
  remove(id: string, scope: RoomDeletion): Promise<void>;
}
