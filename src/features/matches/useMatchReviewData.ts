import { useMemo } from "react";
import competition from "virtual:nupix-replay-competition";
import { buildMatchReview } from "../../data/match-review";
import { recentPreview, type TeamMatch } from "../../data/team-match";
import { HttpError, useResource } from "../../data/use-resource";
import { publishedReview } from "../../replay/published";
import { replayVideos } from "../../replay/videos";
import { matchSummaryQuery, reviewDataState } from "./review-data";

export function useMatchReviewData(id: string) {
  const { cached, source, candidate } = useMemo(
    () => ({ ...matchSummaryQuery(id), candidate: recentPreview(id) }),
    [id],
  );
  const match = useResource<TeamMatch>(source);
  const replay = useResource(publishedReview(id));
  const transient =
    match.error instanceof HttpError ? match.error.status >= 500 || match.error.status === 429 : !!match.error;
  const preview = !cached && (match.loading || transient) ? candidate : undefined;
  const summary = match.data ?? cached ?? preview;
  const demo = replay.data;
  const clips = replayVideos(id);
  return {
    summary,
    provisional: !!preview,
    demo,
    clips,
    retrySummary: match.retry,
    retryDemo: replay.retry,
    ...reviewDataState({ ...match, data: summary }, replay, clips),
    ...buildMatchReview(id, summary, demo, demo && competition[id]),
  };
}
