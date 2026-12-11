import { highlightPosterPath, highlightVideoPath, videoVersion, type ReplayVideo, type VideoManifest } from "./video-format";

const videos = import.meta.glob<ReplayVideo | VideoManifest>("./video/*.json", { eager: true, import: "default" });

export function replayVideos(id: string) {
  const video = videos[`./video/${id}.json`];
  if (!video) return [];
  if ("version" in video) {
    return video.version === videoVersion
      ? video.clips.map(clip => ({
        ...clip,
        src: `/${highlightVideoPath(id, clip.round)}`,
        posterSrc: clip.poster ? `/${highlightPosterPath(id, clip.round)}` : undefined,
        gameAudio: true,
      }))
      : [];
  }
  return [{ ...video, src: `/highlight-videos/${id}.mp4`, posterSrc: undefined, gameAudio: false }];
}

export const highlightLibrary = Object.entries(videos).flatMap(([path, manifest]) => {
  if (!("version" in manifest)) return [];
  const { map, finishedAt } = manifest;
  if (!map || !finishedAt || !Number.isFinite(Date.parse(finishedAt))) return [];
  const matchId = path.slice("./video/".length, -".json".length);
  return replayVideos(matchId).map(clip => ({ ...clip, matchId, map, finishedAt, player: clip.player ?? clip.name }));
}).sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
