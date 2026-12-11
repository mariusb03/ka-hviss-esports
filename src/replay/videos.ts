import { highlightVideoPath, videoVersion, type ReplayVideo, type VideoManifest } from "./video-format";

const videos = import.meta.glob<ReplayVideo | VideoManifest>("./video/*.json", { eager: true, import: "default" });

export function replayVideos(id: string) {
  const video = videos[`./video/${id}.json`];
  if (!video) return [];
  if ("version" in video) {
    return video.version === videoVersion
      ? video.clips.map(clip => ({ ...clip, src: `/${highlightVideoPath(id, clip.round)}`, gameAudio: true }))
      : [];
  }
  return [{ ...video, src: `/highlight-videos/${id}.mp4`, gameAudio: false }];
}
