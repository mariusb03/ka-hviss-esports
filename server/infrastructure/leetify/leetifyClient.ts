import type { PlayerDataProvider } from "../../application/ports/PlayerDataProvider.ts";
import { PlayerDataProviderError } from "../../application/ports/PlayerDataProviderError.ts";
import type { Match } from "../../domain/match/matchTypes.ts";
import type { PlayerProfile } from "../../domain/playerReport.ts";
import { isMatchHistoryPayload, isProfilePayload } from "./validatePayload.ts";

const base = "https://api-public.cs-prod.leetify.com/v3/profile";
const defaultTimeout = 12_000;

function transportError(
  operation: PlayerDataProviderError["operation"],
  error: unknown,
  signal: AbortSignal | undefined,
): unknown {
  if (
    (signal?.aborted && error === signal.reason) ||
    (error instanceof DOMException &&
      (error.name === "TimeoutError" || (error.name === "AbortError" && signal?.aborted)))
  ) {
    return new PlayerDataProviderError(operation, { kind: "timeout" }, error);
  }
  if (error instanceof TypeError || (error instanceof DOMException && error.name === "AbortError")) {
    return new PlayerDataProviderError(operation, { kind: "network" }, error);
  }
  return error;
}

// Warm instances can receive overlapping feed and player queries. Share only
// identical in-flight reads. Never retain a resolved payload or cross credentials.
const pending = new Map<string, Promise<unknown>>();

export function leetifyClient(apiKey: string): PlayerDataProvider {
  const headers = { Authorization: "Bearer " + apiKey };
  async function request(
    operation: PlayerDataProviderError["operation"],
    steamId: string,
    timeout = defaultTimeout,
  ): Promise<unknown> {
    const endpoint = operation === "profile" ? base : base + "/matches";
    const url = endpoint + "?steam64_id=" + encodeURIComponent(steamId);
    const signal = timeout ? AbortSignal.timeout(timeout) : undefined;
    let response: Response;
    try {
      response = await fetch(url, { headers, signal });
    } catch (error) {
      throw transportError(operation, error, signal);
    }
    if (!response.ok) {
      throw new PlayerDataProviderError(operation, {
        kind: "http",
        status: response.status,
        retryAfter: response.headers.get("Retry-After"),
      });
    }
    try {
      return await response.json();
    } catch (error) {
      const failure = transportError(operation, error, signal);
      if (failure instanceof SyntaxError) {
        throw new PlayerDataProviderError(operation, { kind: "invalid-payload" }, failure);
      }
      throw failure;
    }
  }
  function sharedRequest(operation: "matches" | "profile" | "rawMatches", id: string, timeout = defaultTimeout) {
    if (!timeout) return request(operation, id, timeout);
    const key = JSON.stringify([apiKey, operation, timeout, id]);
    const existing = pending.get(key);
    if (existing) return existing;
    const result = request(operation, id, timeout).finally(() => {
      pending.delete(key);
    });
    pending.set(key, result);
    return result;
  }
  return {
    async profile(id: string, timeout?: number) {
      const profile = await sharedRequest("profile", id, timeout);
      if (!isProfilePayload(profile)) throw new PlayerDataProviderError("profile", { kind: "invalid-payload" });
      // The provider can omit metadata that the current profile model declares as required.
      return profile as PlayerProfile;
    },
    async rawMatches(id: string) {
      return sharedRequest("rawMatches", id);
    },
    async matches(id: string, timeout?: number) {
      const matches = await sharedRequest("matches", id, timeout);
      if (!isMatchHistoryPayload(matches))
        throw new PlayerDataProviderError("matches", { kind: "invalid-payload" });
      // Match feeds can use records with incomplete map, score or player metadata.
      return matches as Match[];
    },
  };
}
