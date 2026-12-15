import { highlightClipKey, videoVersion, type ReplayVideo, type VideoManifest } from "./video-format";
import { orderedHighlights, publishedClip, videosForMatch } from "./video-library";
export type { PublishedHighlight } from "./video-library";

const videos = import.meta.glob<ReplayVideo | VideoManifest>("./video/*.json", { eager: true, import: "default" });

export function replayVideos(id: string) {
  return videosForMatch(id, videos[`./video/${id}.json`]);
}

export function sharedHighlight(id: string, clipKey: string) {
  const current = replayVideos(id).find((clip) => highlightClipKey(clip) === clipKey);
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

export const highlightLibrary = orderedHighlights(
  Object.entries(videos).map(([path, video]) => [path.slice("./video/".length, -".json".length), video]),
);
