import { useEffect, useRef, useState } from "react";
import { loadRoom, type Room, type RoomCommand } from "./room-api";
import { saveRoomChange } from "./room-actions";
import {
  readDeviceFavorites,
  readPracticeEntries,
  readSeenStamp,
  restoreDeviceFavorites,
  storeSeenStamp,
} from "./room-storage";

export function useTeamRoom(player: string, onRemoteSaved: () => void) {
  const [room, setRoom] = useState<Room>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [local, setLocal] = useState(() => readPracticeEntries());
  const [lastSeen, setLastSeen] = useState(readSeenStamp);
  const me = room?.id ?? player;
  const items = room?.items ?? local;
  const favorites = readDeviceFavorites();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void loadRoom(signal).then(
      (data) => {
        if (!signal.aborted) setRoom(data);
      },
      () => {
        if (!signal.aborted) setRoom({ enabled: false });
      },
    );
    return () => controller.abort();
  }, []);

  async function save(command: RoomCommand) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setMessage("");
    try {
      const saved = await saveRoomChange(room, local, player, command);
      if ("room" in saved) {
        setRoom(saved.room);
        if ("kind" in command && command.kind === "post") onRemoteSaved();
      } else {
        setLocal(saved.local);
      }
    } catch {
      setMessage("Could not save. Check your connection and duplicate entries.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function markRead() {
    const stamp = items[0]?.created ?? "";
    setLastSeen(stamp);
    storeSeenStamp(stamp);
  }

  function restoreFavorites() {
    try {
      restoreDeviceFavorites(favorites, items);
      setMessage("Favorites merged on this device.");
    } catch {
      setMessage("Storage unavailable.");
    }
  }

  return {
    room,
    me,
    items,
    favorites,
    busy,
    message,
    setMessage,
    lastSeen,
    markRead,
    restoreFavorites,
    submit: (kind: string, body = "", ref: string = crypto.randomUUID()) => save({ kind, body, ref }),
    remove: (id: string) => save({ remove: id }),
  };
}
