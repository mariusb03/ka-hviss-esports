import { players } from "../../shared/players.ts";

// One unavailable profile must never erase a teammate’s match history.
export async function availableRoster<T>(read: (steamId: string, name: string) => Promise<T>) {
  const results = await Promise.allSettled(players.map(({ steamId, name }) => read(steamId, name)));
  return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
}
