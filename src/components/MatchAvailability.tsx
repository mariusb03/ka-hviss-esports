import { publishedReview } from "../replay/published";
import { hasHighlightScan, replayVideos } from "../replay/videos";
import { publicationStatus } from "../replay/publication-status";
import { isReverseClip } from "../replay/video-format";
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
  const { clipLabel: state, canRequest } = publicationStatus({
    replay: replayReady,
    count: clips,
    scanned: complete,
    mode,
    finishedAt,
  });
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
          <strong>Not published</strong>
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
      {!compact && !complete && !clips && canRequest && (
        <a href="nupix-recorder-status://open">Live status on recorder PC</a>
      )}
    </div>
  );
}
