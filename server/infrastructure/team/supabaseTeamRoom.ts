import type { TeamRoomRepository } from "../../application/ports/TeamRoomRepository.ts";
import { TeamUpstreamError } from "../../application/ports/TeamUpstreamError.ts";
import { teamUpstream } from "./upstream.ts";

export function supabaseTeamRoom(url: string, key: string, signal: AbortSignal): TeamRoomRepository {
  const endpoint = url.replace(/\/+$/, "") + "/rest/v1/nupix_room?";
  const headers = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };

  function request(method: "GET" | "POST" | "DELETE", query: URLSearchParams, body?: string) {
    return teamUpstream(signal, async () => {
      const response = await fetch(endpoint + query, { method, headers, body, redirect: "error", signal });
      if (!response.ok) throw new TeamUpstreamError("http");
      if (method === "GET") return response.json() as Promise<unknown>;
    });
  }

  return {
    listVisible(viewer) {
      return request(
        "GET",
        new URLSearchParams({
          or: "(kind.neq.save,owner.eq." + viewer + ")",
          order: "created.desc",
          limit: "1000",
        }),
      );
    },
    async create(owner, entry) {
      await request("POST", new URLSearchParams(), JSON.stringify({ owner, ...entry }));
    },
    async remove(id, scope) {
      const query = new URLSearchParams({ id: "eq." + id, kind: "neq.pick" });
      if (scope.scope === "owner") query.set("owner", "eq." + scope.owner);
      await request("DELETE", query);
    },
  };
}
