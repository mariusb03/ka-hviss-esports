import type { Match } from "../../domain/match/matchTypes.ts";
import type { PlayerProfile } from "../../domain/playerReport.ts";

/**
 * Return complete payloads, including fields outside the known models.
 * HTTP rejections retain the message, status and nullable retryAfter value.
 * Network, timeout and invalid payload errors reject without an upstream status.
 */
export interface PlayerDataProvider {
  /** The default profile timeout is 12 seconds. Overrides are in milliseconds. */
  profile(steamId: string, timeoutMs?: number): Promise<PlayerProfile>;
  /** Only the outer array is checked at runtime. */
  matches(steamId: string): Promise<Match[]>;
  /** Forward the parsed payload even when it is not an array. */
  rawMatches(steamId: string): Promise<unknown>;
}
