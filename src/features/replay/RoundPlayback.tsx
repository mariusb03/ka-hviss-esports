import { useResource } from "../../data/use-resource";
import type { Motion, Round } from "../../replay/review";
import type { Highlight } from "../../replay/highlights";
import RoundPlayer, { type FollowOptions } from "./RoundPlayer";
import "./RoundPlayback.css";

export default function RoundPlayback({
  map,
  round,
  reportId,
  version,
  highlight,
  startMs,
  tools,
  followedName,
  onFollowChange,
}: FollowOptions & {
  map: string;
  round: Round;
  reportId?: string;
  version?: number;
  highlight?: Highlight;
  startMs?: number;
}) {
  const {
    data: motion,
    error,
    retry,
  } = useResource<Motion>(
    reportId && round.hasMotion && !round.motion
      ? "/replay-data/" + reportId + "/v" + version + "/" + round.number + ".json"
      : undefined,
  );
  const data = round.motion ?? motion;
  if (data?.frames.some((frame) => frame.length > 1)) {
    return (
      <RoundPlayer
        tools={tools}
        map={map}
        motion={data}
        economy={round.economy}
        highlight={highlight}
        startMs={startMs}
        reportId={reportId}
        round={round.number}
        followedName={followedName}
        onFollowChange={onFollowChange}
      />
    );
  }
  return error ? (
    <div className="match-review__message">
      <p role="status">Couldn’t load 2D playback.</p>
      <button type="button" className="surface-button" onClick={retry}>
        Retry round
      </button>
    </div>
  ) : (
    <p role="status">
      {round.hasMotion && !motion ? "Loading 2D playback…" : "2D playback is unavailable for this round."}
    </p>
  );
}
