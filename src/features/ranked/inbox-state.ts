import { useMemo, useEffect, useState, useSyncExternalStore } from "react";
import { activity, fresh } from "./activity";
import { identity } from "../../data/identity";
import { useResource } from "../../data/use-resource";
import { loadTeamHistory, type TeamHistory } from "../../data/team-history";
import type { Player } from "../../data/players";
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}
let badge: string[] = [];
const memory = new Set<string>();
export function seen(key: string) {
  try {
    return memory.has(key) || localStorage.getItem(key) === "dismissed";
  } catch {
    return memory.has(key);
  }
}
export function mark(keys: string[]) {
  for (const key of keys) {
    try {
      localStorage.setItem(key, "dismissed");
    } catch {
      memory.add(key);
    }
  }
  listeners.forEach((fn) => fn());
}
export function useBadge(active: string) {
  // Home and Hub already publish from their history resources.
  const fallback = active !== "home" && active !== "hub" ? identity() : undefined;
  const history = useResource(fallback ? loadTeamHistory : undefined);
  usePublishBadge(history.data, fallback);

  return useSyncExternalStore(subscribe, () => badge.filter((k) => !seen(k)).length);
}
export function useActivity(data?: TeamHistory, player?: Player) {
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    if (!player || !data) return;
    const timer = setInterval(() => tick(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [player, data]);
  const feed = useMemo(() => {
    if (!player || !data) return;
    const { items, duel } = activity(data.matches, player, now);
    const partial = !data.live || data.incomplete;
    return {
      duel,
      partial,
      items: items.map((item) => ({
        ...item,
        readKey: item.key.startsWith("nupix:rank-alert:")
          ? item.key
          : "nupix:inbox:" + player.steamId + ":" + item.key,
        recent: !partial && fresh(item.at, now),
      })),
    };
  }, [data, player, now]);
  return feed;
}
export function usePublishBadge(data: TeamHistory | undefined, player: Player | undefined) {
  const feed = useActivity(data, player);
  useEffect(() => {
    if (!data) return;
    badge = feed?.items.filter((i) => i.recent).map((i) => i.readKey) ?? [];
    listeners.forEach((fn) => fn());
  }, [feed, player, data]);
}

export function useUnread(keys: string[]) {
  return useSyncExternalStore(subscribe, () => keys.filter((k) => !seen(k)).length);
}
