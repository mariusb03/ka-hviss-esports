import { useState, useEffect } from "react";
import { rememberVolume, restoreVolume } from "../replay/volume";
export default function MiniPlayer() {
  const [media, set] = useState<{ src: string; time: number }>();
  useEffect(() => {
    function open(e: Event) {
      set((e as CustomEvent).detail);
    }
    const close = () => set(undefined);
    window.addEventListener("highlight-selected", close);
    function stop(e: Event) {
      if (e.target instanceof HTMLVideoElement && e.target.closest(".clip-stage")) set(undefined);
    }
    window.addEventListener("mini-player", open);
    document.addEventListener("play", stop, true);
    return () => {
      window.removeEventListener("mini-player", open);
      window.removeEventListener("highlight-selected", close);
      document.removeEventListener("play", stop, true);
    };
  }, []);
  return media ? (
    <aside className="mini-player">
      <button onClick={() => set(undefined)}>Close player ×</button>
      <video
        src={media.src}
        key={media.src}
        controls
        playsInline
        autoPlay
        ref={restoreVolume}
        onVolumeChange={(e) => rememberVolume(e.currentTarget)}
        onLoadedMetadata={(e) => (e.currentTarget.currentTime = media.time)}
      />
    </aside>
  ) : null;
}
