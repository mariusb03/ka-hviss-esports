import { players } from "../../data/players";
import { portrait } from "../../data/stage";
import { scoreLabel } from "../../replay/verified-scores";
import { useEffect, useEffectEvent, useState } from "react";
import { restoreVolume, rememberVolume } from "../../replay/volume";
import { highlightTitle } from "../../replay/video-format";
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
  play,
}: {
  clip: PublishedHighlight;
  advance: () => void;
  canAdvance: boolean;
  play: boolean;
}) {
  const [count, setCount] = useState(0);
  const advanceClip = useEffectEvent(advance);
  useEffect(() => {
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
  const member = players.find((p) => p.name === clip.player);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return (
    <>
      <div className="clip-stage" data-ace={clip.kind === "ace"}>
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
          ref={restoreVolume}
          onVolumeChange={(e) => rememberVolume(e.currentTarget)}
          onEnded={() => {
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
            <div className="clip-intro">
              <small>
                {clip.score && scoreLabel(clip.score) + " · "}Round {clip.round} · {highlightTitle(clip)}
              </small>
              <b>{clip.player}</b>
            </div>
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
