import { isEnemyDuel } from "../../replay/round-insights";
import { roundClock } from "../../replay/clock";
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
  return (
    <>
      {error ? (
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
      )}
      {!tools.blind && <RoundFacts round={round} />}
    </>
  );
}

export function RoundFacts({ round }: { round: Round }) {
  const duels = round.duels.filter(isEnemyDuel);
  const opening = duels[0];
  return (
    <dl className="round-facts">
      <div>
        <dt>Round winner</dt>
        <dd>{round.economy?.winner ?? "Unavailable"}</dd>
      </div>
      <div>
        <dt>Opening kill</dt>
        <dd>
          {opening
            ? `${opening.attacker.name} · ${roundClock(Math.ceil(opening.seconds * 1000))}`
            : "None recorded"}
        </dd>
      </div>
      <div>
        <dt>Enemy kills</dt>
        <dd>{duels.length}</dd>
      </div>
      <div>
        <dt>Trades</dt>
        <dd>{duels.filter((duel) => duel.delay != null).length}</dd>
      </div>
    </dl>
  );
}
