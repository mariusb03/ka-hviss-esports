import { useState } from "react";
import type { PublishedHighlight } from "../replay/videos";
import { players } from "../data/players";
import { mapPhoto, portrait } from "../data/stage";
export default function ClipPreview({ clip }: { clip: PublishedHighlight }) {
  const [preview, show] = useState(false);
  const member = players.find((p) => p.name.toLowerCase() === clip.player.toLowerCase());
  return (
    <span
      className="clip-thumb"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse" && !matchMedia("(prefers-reduced-motion:reduce)").matches) show(true);
      }}
      onPointerLeave={() => show(false)}
    >
      <img alt="" loading="lazy" src={clip.posterSrc ?? mapPhoto(clip.map)} />
      {member && <img loading="lazy" {...portrait(member)} alt="" />}
      {preview && (
        <video muted playsInline autoPlay onEnded={() => show(false)} onError={() => show(false)} src={clip.src} />
      )}
    </span>
  );
}
