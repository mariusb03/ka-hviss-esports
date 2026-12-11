export type ReplayVideo = {
  round: number;
  name: string;
  kills: number;
  momentMs: number;
};

const videos = import.meta.glob<ReplayVideo>("./video/*.json", { eager: true, import: "default" });

export function replayVideo(id: string) {
  if (!Object.hasOwn(videos, `./video/${id}.json`)) return;
  return { ...videos[`./video/${id}.json`], src: `/highlight-videos/${id}.mp4` };
}
