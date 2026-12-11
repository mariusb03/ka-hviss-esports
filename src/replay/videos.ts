import { highlightClipKey, highlightPosterPath, highlightVideoPath, videoVersion, type ReplayVideo, type VideoManifest } from "./video-format";

const videos = import.meta.glob<ReplayVideo | VideoManifest>("./video/*.json", { eager: true, import: "default" });

export type PublishedHighlight = ReplayVideo & {
  matchId: string;
  player: string;
  map?: string;
  finishedAt?: string;
  src: string;
  posterSrc?: string;
  gameAudio: boolean;
};

export function replayVideos(id: string): PublishedHighlight[] {
  const video = videos[`./video/${id}.json`];
  if (!video) return [];
  if ("version" in video) {
    return video.version === videoVersion
      ? video.clips.map(clip => ({
        ...clip,
        matchId: id,
        player: clip.player ?? clip.name,
        map: video.map,
        finishedAt: video.finishedAt,
        src: `/${highlightVideoPath(id, clip.round)}`,
        posterSrc: clip.poster ? `/${highlightPosterPath(id, clip.round)}` : undefined,
        gameAudio: true,
      }))
      : [];
  }
  return [{ ...video, matchId: id, player: video.player ?? video.name, src: `/highlight-videos/${id}.mp4`, gameAudio: false }];
}

export function sharedHighlight(id: string, clipKey: string) {
  return replayVideos(id).find(clip => highlightClipKey(clip) === clipKey);
}

export const highlightLibrary = Object.keys(videos)
  .flatMap(path => replayVideos(path.slice("./video/".length, -".json".length)))
  .filter((clip): clip is PublishedHighlight & { map: string; finishedAt: string } =>
    Boolean(clip.map && clip.finishedAt && Number.isFinite(Date.parse(clip.finishedAt))))
  .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
