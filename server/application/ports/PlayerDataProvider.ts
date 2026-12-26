import type { Match } from "../../domain/match/matchTypes.ts";
import type { PlayerProfile } from "../../domain/playerReport.ts";

/**
 * Return complete payloads, including fields outside the known models.
 * PlayerDataProviderError classifies provider failures. HTTP rejections retain
 * the upstream status and nullable Retry-After value.
 */
export interface PlayerDataProvider {
  /** The default profile timeout is 12 seconds. Overrides are in milliseconds. */
  profile(steamId: string, timeoutMs?: number): Promise<PlayerProfile>;
  /** Validate match history structure. The default timeout is 12 seconds. */
  matches(steamId: string, timeoutMs?: number): Promise<Match[]>;
  /** Return any parsed JSON value. The default timeout is 12 seconds. */
  rawMatches(steamId: string): Promise<unknown>;
}
