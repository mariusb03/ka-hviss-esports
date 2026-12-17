import { isArchived } from "./archive-visibility.ts";
import { personalize } from "./highlight-quality.ts";
import {
  highlightClipKey,
  highlightPosterPath,
  highlightVideoPath,
  videoVersion,
  type ReplayVideo,
  type VideoManifest,
} from "./video-format.ts";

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

export function allVideosForMatch(id: string, video?: ReplayVideo | VideoManifest): PublishedHighlight[] {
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

export function videosForMatch(id: string, video?: ReplayVideo | VideoManifest) {
  return allVideosForMatch(id, video).filter((clip) => !isArchived(id, clip));
}

export function savedVideosForMatch(id: string, video?: ReplayVideo | VideoManifest) {
  const clips = allVideosForMatch(id, video);
  if (!video || !("version" in video) || !video.previousClips?.length) return clips;
  const keys = new Set(clips.map(highlightClipKey));
  for (const previous of video.previousClips) {
    const key = highlightClipKey(previous);
    if (keys.has(key)) continue;
    keys.add(key);
    clips.push(publishedClip(id, previous, video, 2));
  }
  return clips;
}

export function orderedHighlights(manifests: [string, ReplayVideo | VideoManifest][]) {
  return personalize(
    manifests
      .flatMap(([id, video]) => videosForMatch(id, video))
      .filter((clip): clip is PublishedHighlight & { map: string; finishedAt: string } =>
        Boolean(clip.map && clip.finishedAt && Number.isFinite(Date.parse(clip.finishedAt))),
      )
      .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt)),
  );
}
