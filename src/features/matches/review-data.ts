import { HttpError } from "../../data/http.ts";
import { recentMatch, type TeamMatch } from "../../data/team-match.ts";
import type { Review } from "../../replay/review.ts";
import type { PublishedHighlight } from "../../replay/videos.ts";

export function matchSummaryQuery(id: string) {
  const cached = recentMatch(id);
  return { cached, source: cached ? undefined : "/api/matches?match=" + id };
}

type Resource<T> = { data?: T; loading: boolean; error?: Error };

export function reviewDataState(
  match: Resource<TeamMatch>,
  replay: Resource<Review>,
  clips: readonly PublishedHighlight[],
) {
  const summaryStatus = match.loading
    ? "loading"
    : match.error instanceof HttpError && match.error.status === 404
      ? "missing"
      : match.error
        ? "error"
        : "ready";
  const demoStatus = replay.loading ? "loading" : replay.error ? "error" : replay.data ? "ready" : "missing";
  return {
    summaryStatus,
    demoStatus,
    map: match.data?.map_name || replay.data?.map || clips[0]?.map || "",
    finishedAt: match.data?.finished_at || clips[0]?.finishedAt,
    mode: match.data?.data_source,
  };
}
