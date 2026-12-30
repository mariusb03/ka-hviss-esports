import { isFlag, usePreference } from "../../components/usePreference";
import { useState } from "react";
import { nukeFloor } from "../../replay/motion";
import type { Motion, Position } from "../../replay/review";
import { effectiveFollow, followedPlayerName, resolveFollow, type FloorMode } from "./round-selectors";

export function useRoundView(
  motion: Motion,
  ms: number,
  nuke: boolean,
  director: boolean,
  direct: (enabled: boolean) => void,
  followedName: string | undefined,
  onFollowChange: (name: string | undefined) => void,
  startMs?: number,
) {
  const [manual, setFollow] = useState(() => resolveFollow(motion.players, followedName));
  const [floorMode, setFloorMode] = useState<FloorMode>(() => {
    if (manual !== null) return "follow";
    // Duel links start 2.5s before the exchange. Prefer its floor over the last viewed floor.
    const duel =
      nuke && startMs != null && motion.deaths.find((d) => Math.ceil(d.seconds * 1000) === startMs + 2500);
    if (duel && duel.at) return nukeFloor(duel.at);
    try {
      const saved = sessionStorage.getItem("nu:floor");
      if (saved === "lower" || saved === "upper" || saved === "both") return saved;
    } catch {
      /* session */
    }
    return nuke ? "upper" : "both";
  });
  const [solo, isolate] = useState(false);
  const [vision, cones] = usePreference("nupix:radar:vision", false, isFlag);
  const [showUtility, setShowUtility] = usePreference("nupix:radar:showUtility", true, isFlag);
  const [showNames, setShowNames] = usePreference("nupix:radar:showNames", true, isFlag);
  const [showTrails, setShowTrails] = usePreference("nupix:radar:showTrails", true, isFlag);

  function followPlayer(player: number | null) {
    direct(false);
    setFollow(player);
    onFollowChange(followedPlayerName(motion.players, player));
    if (nuke) setFloorMode(player === null ? "both" : "follow");
  }
  function floorForSeek(at?: Position) {
    const floor = nuke && at ? nukeFloor(at) : null;
    if (floor && floorMode !== "both") setFloorMode(floor);
    return floor;
  }

  return {
    follow: effectiveFollow(motion, ms, director, manual),
    followPlayer,
    floorMode,
    setFloorMode(mode: FloorMode) {
      direct(false);
      setFloorMode(mode);
    },
    floorForSeek,
    solo,
    isolate,
    vision,
    cones,
    showUtility,
    setShowUtility,
    showNames,
    setShowNames,
    showTrails,
    setShowTrails,
  };
}
