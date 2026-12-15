import { roomAccess, roomEntry } from "../domain/team/teamRoomRules.ts";
import type { TeamRoomRepository } from "./ports/TeamRoomRepository.ts";

export type RoomCommand =
  | { type: "logout" }
  | { type: "remove"; id: string }
  | { type: "create"; input: { kind?: unknown; ref?: unknown; body?: unknown } };

export function teamRoomService(repository: TeamRoomRepository, now = Date.now) {
  async function visibleRoom(access: NonNullable<ReturnType<typeof roomAccess>>) {
    return { enabled: true, ...access, items: await repository.listVisible(access.id) };
  }

  return {
    async read(id: string | null) {
      const access = roomAccess(id);
      return access ? visibleRoom(access) : { enabled: true };
    },
    async write(id: string | null, command: RoomCommand) {
      const access = roomAccess(id);
      if (!access) return null;
      if (command.type === "logout") return { logout: true, data: { enabled: true } };

      if (command.type === "remove") {
        await repository.remove(
          command.id,
          access.admin ? { scope: "moderator" } : { scope: "owner", owner: access.id },
        );
      } else {
        const entry = roomEntry(command.input, new Date(now()).toISOString().slice(0, 10));
        if (!entry) return null;
        await repository.create(access.id, entry);
      }
      return { logout: false, data: await visibleRoom(access) };
    },
  };
}
