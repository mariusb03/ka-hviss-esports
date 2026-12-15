import { TeamUpstreamError } from "../../application/ports/TeamUpstreamError.ts";

// The caller supplies one signal for the whole request, including any read after a mutation.
export async function teamUpstream<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  try {
    signal.throwIfAborted();
    return await run();
  } catch (error) {
    if (
      signal.aborted &&
      (error === signal.reason || (error instanceof DOMException && error.name === "AbortError"))
    ) {
      throw new TeamUpstreamError("timeout");
    }
    if (error instanceof TypeError) throw new TeamUpstreamError("network");
    if (error instanceof SyntaxError) throw new TeamUpstreamError("invalid-response");
    throw error;
  }
}
