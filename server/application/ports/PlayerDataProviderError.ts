type PlayerDataOperation = "profile" | "matches" | "rawMatches";

type ProviderFailure =
  | { kind: "http"; status: number; retryAfter: string | null }
  | { kind: "network" }
  | { kind: "timeout" }
  | { kind: "invalid-payload" };

export class PlayerDataProviderError extends Error {
  readonly operation: PlayerDataOperation;
  readonly failure: ProviderFailure;

  constructor(operation: PlayerDataOperation, failure: ProviderFailure, cause?: unknown) {
    const resource = operation === "profile" ? "profile" : "matches";
    const messages = {
      http: "Could not load player " + resource,
      network: "Could not load player " + resource,
      timeout: "Upstream request timed out",
      "invalid-payload": "Invalid upstream response",
    };
    super(messages[failure.kind], { cause });
    this.name = "PlayerDataProviderError";
    this.operation = operation;
    this.failure = failure;
  }
}
