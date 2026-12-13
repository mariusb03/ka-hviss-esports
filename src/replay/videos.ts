import {
  highlightClipKey,
  highlightPosterPath,
  highlightVideoPath,
  videoVersion,
  type ReplayVideo,
  type VideoManifest,
} from "./video-format";

const videos = import.meta.glob<ReplayVideo | VideoManifest>("./video/*.json", { eager: true, import: "default" });

export type PublishedHighlight = ReplayVideo & {
  matchId: string;
  player: string;
  map?: string;
  finishedAt?: string;
  score?: string;
  src: string;
  posterSrc?: string;
  gameAudio: boolean;
};

function publishedClip(
  id: string,
  clip: ReplayVideo,
  manifest: VideoManifest,
  version = manifest.version,
): PublishedHighlight {
  const kind = clip.kind === "one-tap" && !clip.singleShot ? undefined : clip.kind;
  return {
    ...clip,
    kind,
    matchId: id,
    player: clip.player ?? clip.name,
    map: manifest.map,
    finishedAt: manifest.finishedAt,
    score: manifest.score,
    src: `/${highlightVideoPath(id, clip, version)}`,
    posterSrc: clip.poster ? `/${highlightPosterPath(id, clip, version)}` : undefined,
    gameAudio: true,
  };
}

export function replayVideos(id: string): PublishedHighlight[] {
  const video = videos[`./video/${id}.json`];
  if (!video) return [];
  if ("version" in video) {
    return video.version === 2 || video.version === videoVersion
      ? [
          ...video.clips.map((clip) => publishedClip(id, clip, video)),
          ...(video.reverseClips ?? []).map((clip) => publishedClip(id, clip, video, videoVersion)),
        ]
      : [];
  }
  return [
    {
      ...video,
      matchId: id,
      player: video.player ?? video.name,
      src: `/highlight-videos/${id}.mp4`,
      gameAudio: false,
    },
  ];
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

export const highlightLibrary = Object.keys(videos)
  .flatMap((path) => replayVideos(path.slice("./video/".length, -".json".length)))
  .filter((clip): clip is PublishedHighlight & { map: string; finishedAt: string } =>
    Boolean(clip.map && clip.finishedAt && Number.isFinite(Date.parse(clip.finishedAt))),
  )
  .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
