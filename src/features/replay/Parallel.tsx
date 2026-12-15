import { useResource } from "../../data/use-resource";
import type { Motion, Round } from "../../replay/review";
import { frameAt, roundDuration } from "../../replay/playback";
import maps from "../../replay/maps.json";
import ReplayMap from "./ReplayMap";

export function Parallel({
  round,
  map,
  id,
  version,
  ms,
}: {
  round: Round;
  map: string;
  id?: string;
  version?: number;
  ms: number;
}) {
  const { data, error } = useResource<Motion>(
    !round.motion && round.hasMotion && id
      ? "/replay-data/" + id + "/v" + version + "/" + round.number + ".json"
      : undefined,
  );
  const motion = round.motion ?? data;
  if (!motion?.frames.length)
    return <p>{error || !round.hasMotion ? "Round unavailable" : "Loading comparison…"}</p>;
  const t = Math.min(ms, roundDuration(motion));
  return (
    <div>
      <b>
        Round {round.number} · {t < ms ? "Finished" : "Synced"}
      </b>
      <ReplayMap
        map={map}
        calibration={maps[map as keyof typeof maps]}
        motion={motion}
        frame={frameAt(motion, t, null, true)}
        follow={null}
        ms={t}
        showNames
        showUtility
        shownFloor="both"
      />
    </div>
  );
}
