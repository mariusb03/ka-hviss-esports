import { useMemo } from "react";
import competition from "virtual:nupix-replay-competition";
import { buildMatchReview } from "../../data/match-review";
import type { TeamMatch } from "../../data/team-match";
import { useResource } from "../../data/use-resource";
import { publishedReview } from "../../replay/published";
import { replayVideos } from "../../replay/videos";
import { matchSummaryQuery, reviewDataState } from "./review-data";

export function useMatchReviewData(id: string) {
  const { cached, source } = useMemo(() => matchSummaryQuery(id), [id]);
  const match = useResource<TeamMatch>(source);
  const replay = useResource(publishedReview(id));
  const { data: summary = cached } = match;
  const demo = replay.data;
  const clips = replayVideos(id);
  return {
    summary,
    demo,
    clips,
    retrySummary: match.retry,
    retryDemo: replay.retry,
    ...reviewDataState({ ...match, data: summary }, replay, clips),
    ...buildMatchReview(id, summary, demo, demo && competition[id]),
  };
}
