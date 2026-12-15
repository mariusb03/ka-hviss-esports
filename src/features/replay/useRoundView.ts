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
) {
  const [manual, setFollow] = useState(() => resolveFollow(motion.players, followedName));
  const [floorMode, setFloorMode] = useState<FloorMode>(() => {
    if (manual !== null) return "follow";
    try {
      const saved = sessionStorage.getItem("nu:floor");
      if (saved === "lower" || saved === "upper") return saved;
    } catch {
      /* session */
    }
    return "both";
  });
  const [solo, isolate] = useState(false);
  const [vision, cones] = useState(false);
  const [showUtility, setShowUtility] = useState(true);
  const [showNames, setShowNames] = useState(true);
  const [showTrails, setShowTrails] = useState(true);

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
    setFloorMode,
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
