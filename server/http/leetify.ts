import type { VercelResponse } from "@vercel/node";
import type { PlayerDataProvider } from "../application/ports/PlayerDataProvider.ts";
import { PlayerDataProviderError } from "../application/ports/PlayerDataProviderError.ts";
import { leetifyClient } from "../infrastructure/leetify/leetifyClient.ts";
import { sendError } from "./errorResponse.ts";

export async function withLeetify(res: VercelResponse, run: (client: PlayerDataProvider) => Promise<unknown>) {
  const key = process.env.LEETIFY_API_KEY;
  if (!key) return sendError(res, 500, "LEETIFY_API_KEY is missing");
  try {
    return await run(leetifyClient(key));
  } catch (error) {
    if (error instanceof PlayerDataProviderError) {
      const { failure, operation, message } = error;
      switch (failure.kind) {
        case "http":
          console.error("Player data provider failed", failure.kind, operation, failure.status);
          if (failure.retryAfter) res.setHeader("Retry-After", failure.retryAfter);
          return sendError(res, failure.status, message);
        case "timeout":
          console.error("Player data provider failed", failure.kind, operation);
          return sendError(res, 504, message);
        case "network":
        case "invalid-payload":
          console.error("Player data provider failed", failure.kind, operation);
          return sendError(res, 502, message);
      }
    }
    console.error("Unexpected player data request failure");
    return sendError(res, 500, "Something went wrong");
  }
}
