import { isReverseClip } from "../replay/video-format.ts";
import type { PublishedHighlight } from "../replay/video-library.ts";

// The gallery library is already ordered newest first, including its order within each match.
export function clipPreview(library: readonly PublishedHighlight[], reverse: boolean) {
  const clips = library.filter((clip) => isReverseClip(clip) === reverse);
  return { count: clips.length, latest: clips.at(0) };
}

export type DigestClip = { file: string; key: string; title: string };
export type DigestClips = [matchId: string, clips: DigestClip[]][];

export function digestLinks(groups: DigestClips) {
  return groups.flatMap(([matchId, clips]) =>
    clips.map(({ file, key, title }) => ({
      src: "/highlight-videos/" + matchId + file,
      href: "#highlights/" + matchId + "/" + key,
      title,
    })),
  );
}

export function recentForm<T extends { finished_at: string }>(games: readonly T[]) {
  return games
    .filter((g) => Number.isFinite(Date.parse(g.finished_at)))
    .sort((a, b) => Date.parse(b.finished_at) - Date.parse(a.finished_at))
    .slice(0, 10);
}
