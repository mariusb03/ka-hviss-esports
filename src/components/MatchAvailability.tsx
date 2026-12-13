import { publishedReview } from "../replay/published";
import { hasHighlightScan, replayVideos } from "../replay/videos";
import { canRecordHighlight, isReverseClip } from "../replay/video-format";
import "./TeamReview.css";

export default function MatchAvailability({
  id,
  mode,
  finishedAt,
  compact,
}: {
  id: string;
  mode?: string;
  finishedAt?: string;
  compact?: boolean;
}) {
  const replayReady = Boolean(publishedReview(id));
  const videos = replayVideos(id);
  const clips = videos.length;
  const reverse = videos.filter(isReverseClip).length;
  const complete = hasHighlightScan(id);
  const state = clips
    ? `${clips} ${clips === 1 ? "clip" : "clips"} ready`
    : complete
      ? "No qualifying clips"
      : mode && !mode.startsWith("matchmaking")
        ? "Clips unavailable for this mode"
        : finishedAt && !canRecordHighlight(finishedAt)
          ? "Outside the automatic clip window"
          : replayReady
            ? "Awaiting highlight scan"
            : "Waiting for demo";
  return (
    <div
      className={`review-availability${compact ? " review-availability--compact" : ""}`}
      aria-label="Match replay and clip availability"
    >
      <div>
        <span>2D replay</span>
        {replayReady ? (
          <a data-ready="true" href={`#review-${id}/rounds`}>
            Ready
          </a>
        ) : (
          <strong>Waiting for demo</strong>
        )}
      </div>
      <div>
        <span>Highlights</span>
        {clips ? (
          <a data-ready="true" href={`#review-${id}/highlights${reverse === clips ? "/reverse" : ""}`}>
            {state}
          </a>
        ) : (
          <strong>{state}</strong>
        )}
        {compact && reverse > 0 && reverse < clips && (
          <a href={`#review-${id}/highlights/reverse`}>Reverse ({reverse})</a>
        )}
      </div>
      {!compact && !complete && !clips && mode?.startsWith("matchmaking") && canRecordHighlight(finishedAt) && (
        <a href="nupix-recorder-status://open">Live status on recorder PC</a>
      )}
    </div>
  );
}
