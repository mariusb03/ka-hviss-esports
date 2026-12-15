import type { ComparisonData, PlayerReport } from "../../../server/application/playerService.ts";
import { useResource } from "../../data/use-resource.ts";

type PlayerViews = { report: PlayerReport; comparison: ComparisonData };

export function playerQuery(steamId: string, view: keyof PlayerViews) {
  return "/api/player?steamId=" + steamId + "&view=" + view;
}

export function usePlayerQuery<View extends keyof PlayerViews>(steamId: string, view: View) {
  return useResource<PlayerViews[View]>(playerQuery(steamId, view));
}
