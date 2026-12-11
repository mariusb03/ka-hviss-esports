export type ReplayVideo = {
  round: number;
  name: string;
  kills: number;
  momentMs: number;
};

export const videoVersion = 2;

export type VideoManifest = {
  version: typeof videoVersion;
  clips: ReplayVideo[];
};

export function highlightVideoPath(id: string, round: number) {
  return `highlight-videos/${id}/v${videoVersion}/round-${round}.mp4`;
}
