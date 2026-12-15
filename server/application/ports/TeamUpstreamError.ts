export class TeamUpstreamError extends Error {
  readonly kind: "timeout" | "network" | "http" | "invalid-response";

  constructor(kind: TeamUpstreamError["kind"]) {
    super("Team room upstream request failed");
    this.name = "TeamUpstreamError";
    this.kind = kind;
  }
}
