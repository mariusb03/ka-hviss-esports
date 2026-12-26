import { highlightClipKey } from "../replay/video-format";
import type { PublishedHighlight } from "../replay/videos";
import ShareLink from "./ShareLink";

export default function ShareHighlight({ clip }: { clip: PublishedHighlight }) {
  return (
    <ShareLink
      href={`#highlights/${clip.matchId}/${highlightClipKey(clip)}`}
      label="Share moment"
      subject={`Share ${clip.player}’s round ${clip.round} highlight`}
      clipStyle
    />
  );
}
