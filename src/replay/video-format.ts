export type ReplayVideo = {
  round: number;
  name: string;
  player?: string;
  poster?: boolean;
  kills: number;
  momentMs: number;
};

export const videoVersion = 2;

export type VideoManifest = {
  version: typeof videoVersion;
  clips: ReplayVideo[];
  map?: string;
  finishedAt?: string;
};

export function highlightVideoPath(id: string, round: number) {
  return `highlight-videos/${id}/v${videoVersion}/round-${round}.mp4`;
}

export function highlightPosterPath(id: string, round: number) {
  return highlightVideoPath(id, round).replace(/\.mp4$/, ".jpg");
}

export function highlightClipKey(clip: Pick<ReplayVideo, "round" | "momentMs">) {
  return `${clip.round}-${clip.momentMs}`;
}
