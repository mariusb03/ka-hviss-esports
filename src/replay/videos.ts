import scores from "virtual:nupix-clip-scores";
import { highlightClipKey, videoVersion, type ReplayVideo, type VideoManifest } from "./video-format";
import { allVideosForMatch, orderedHighlights, publishedClip, videosForMatch } from "./video-library";
export type { PublishedHighlight } from "./video-library";

const rawVideos = import.meta.glob<ReplayVideo | VideoManifest>("./video/*.json", {
  eager: true,
  import: "default",
});

const videos = Object.fromEntries(
  Object.entries(rawVideos).map(([path, video]) => {
    const id = path.slice("./video/".length, -".json".length);
    return [path, "version" in video ? { ...video, score: scores[id] } : video];
  }),
);

export function replayVideos(id: string) {
  return videosForMatch(id, videos[`./video/${id}.json`]);
}

export function sharedHighlight(id: string, clipKey: string) {
  const current = allVideosForMatch(id, videos[`./video/${id}.json`]).find(
    (clip) => highlightClipKey(clip) === clipKey,
  );
  if (current) return current;
  const manifest = videos[`./video/${id}.json`];
  if (manifest && "version" in manifest) {
    const previous = manifest.previousClips?.find((clip) => highlightClipKey(clip) === clipKey);
    if (previous) return publishedClip(id, previous, manifest, 2);
  }
}

export function hasHighlightScan(id: string) {
  const manifest = videos[`./video/${id}.json`];
  return Boolean(
    manifest && "version" in manifest && (manifest.version === 2 || manifest.version === videoVersion),
  );
}

const manifests = Object.entries(videos).map(([path, video]): [string, ReplayVideo | VideoManifest] => [
  path.slice("./video/".length, -".json".length),
  video,
]);
export const highlightLibrary = orderedHighlights(manifests);
export const savedClipSource = manifests
  .flatMap(([id, video]) => allVideosForMatch(id, video))
  .sort((a, b) => Date.parse(b.finishedAt ?? "") - Date.parse(a.finishedAt ?? ""));
