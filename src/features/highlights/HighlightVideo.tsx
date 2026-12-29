import { players } from "../../data/players";
import { portrait } from "../../data/stage";
import { PlayIcon } from "@phosphor-icons/react";
import { mapLabel } from "../../data/match-format";
import { useRef, useCallback, useEffect, useEffectEvent, useState } from "react";
import { restoreVolume, rememberVolume } from "../../replay/volume";
import { highlightTitle, isReverseClip } from "../../replay/video-format";
import type { PublishedHighlight } from "../../replay/videos";

const lightBuffers = new WeakMap<HTMLVideoElement, HTMLCanvasElement>();
function lightStage({ currentTarget: video }: React.SyntheticEvent<HTMLVideoElement>) {
  if (
    document.documentElement.dataset.reduce === "true" ||
    !video.videoWidth ||
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    video.dataset.noLight
  )
    return;
  const canvas = lightBuffers.get(video) ?? document.createElement("canvas");
  lightBuffers.set(video, canvas);
  if (canvas.width !== 1) canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  try {
    ctx.drawImage(video, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    video.parentElement?.style.setProperty("--glow", "rgb(" + r + " " + g + " " + b + " / .58)");
  } catch {
    video.dataset.noLight = "true";
  }
}
export default function HighlightVideo({
  clip,
  advance,
  canAdvance,
  onSpeed,
  play,
}: {
  clip: PublishedHighlight;
  advance: () => void;
  canAdvance: boolean;
  onSpeed?: (rate: number) => void;
  play: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const bind = useCallback((node: HTMLVideoElement | null) => {
    video.current = node;
    if (node) restoreVolume(node);
  }, []);
  const syncRate = useEffectEvent(() => onSpeed?.(video.current?.playbackRate ?? 1));
  const [count, setCount] = useState(0);
  const advanceClip = useEffectEvent(advance);
  useEffect(() => {
    syncRate();
    window.dispatchEvent(new Event("highlight-selected"));
  }, [clip.src]);
  useEffect(() => {
    if (!count) return;
    if (!canAdvance) {
      const cancel = setTimeout(() => setCount(0), 0);
      return () => clearTimeout(cancel);
    }
    const timer = setTimeout(() => {
      if (count === 1) {
        setCount(0);
        advanceClip();
      } else setCount(count - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [count, canAdvance]);
  const member = players.find((p) => p.name.toLowerCase() === clip.player.toLowerCase());
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return (
    <>
      <div
        className="clip-stage"
        data-ace={clip.kind === "ace"}
        data-cut={isReverseClip(clip) ? "reverse" : clip.kind === "ace" ? "ace" : "play"}
      >
        <video
          onLoadedMetadata={(e) => {
            try {
              if (location.hash.includes("resume=1")) {
                const t = Number(localStorage.getItem("watch:" + clip.src));
                if (t > 0 && t < e.currentTarget.duration - 1) e.currentTarget.currentTime = t;
              }
            } catch {
              /* blocked */
            }
          }}
          onTimeUpdate={(e) => {
            lightStage(e);
            try {
              if (!e.currentTarget.paused)
                localStorage.setItem("watch:" + clip.src, String(Math.floor(e.currentTarget.currentTime)));
            } catch {
              /* blocked */
            }
          }}
          key={attempt}
          src={clip.src}
          poster={clip.posterSrc}
          autoPlay={play}
          ref={bind}
          onRateChange={(e) => onSpeed?.(e.currentTarget.playbackRate)}
          onVolumeChange={(e) => rememberVolume(e.currentTarget)}
          onEnded={(event) => {
            event.currentTarget.playbackRate = 1;
            if (canAdvance) setCount((current) => current || 3);
          }}
          controls
          onPlay={() => {
            setCount(0);
            setStarted(true);
            try {
              const list = JSON.parse(localStorage.getItem("nupix:watched") ?? "[]");
              localStorage.setItem(
                "nupix:watched",
                JSON.stringify([clip.src, ...list.filter((v: string) => v !== clip.src)].slice(0, 12)),
              );
              window.dispatchEvent(new Event("clip-play"));
            } catch {
              /* blocked */
            }
          }}
          playsInline
          preload="metadata"
          aria-labelledby="active-highlight"
          onError={() => setFailed(true)}
        />
        {count > 0 && canAdvance && (
          <button className="countdown" onClick={() => setCount(0)}>
            Next in {count} · Cancel
          </button>
        )}
        {!started && !failed && (
          <>
            {member && (
              <div className="clip-hero" aria-hidden="true">
                <span className="reel-number">{member.number}</span>
                <i />
                <i />
                <i />
                <img {...portrait(member)} alt="" />
              </div>
            )}
            <div className="clip-intro" aria-hidden="true">
              <small>
                {clip.map && mapLabel(clip.map) + " · "}R{clip.round}
              </small>
              <b>{clip.player}</b>
              <em>{highlightTitle(clip)}</em>
            </div>
            <button
              type="button"
              className="premiere-play"
              aria-label={"Play clip · " + clip.player + " · " + highlightTitle(clip)}
              onClick={() => {
                const node = video.current;
                if (!node) return;
                node.focus({ preventScroll: true });
                void node.play().catch(() => {
                  if (node.error) setFailed(true);
                });
              }}
            >
              <PlayIcon weight="fill" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {failed && (
        <div className="highlight-watch__error">
          <p role="status">This clip couldn’t load.</p>
          <button
            type="button"
            className="surface-button"
            onClick={() => {
              setFailed(false);
              setStarted(false);
              onSpeed?.(1);
              setAttempt((value) => value + 1);
            }}
          >
            Retry video
          </button>
        </div>
      )}
    </>
  );
}
