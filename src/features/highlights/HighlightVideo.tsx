import { playbackRate, rememberRate, resumePoint, saveProgress, rates } from "./clip-progress";
import { scoreLabel } from "../../replay/verified-scores";
import { useCallback, useRef, useEffect, useEffectEvent, useState } from "react";
import { restoreVolume, rememberVolume } from "../../replay/volume";
import { highlightClipKey, highlightTitle } from "../../replay/video-format";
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
  const [speed, setSpeed] = useState(playbackRate);
  const [resume, setResume] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const attach = useCallback((node: HTMLVideoElement | null) => {
    videoRef.current = node;
    restoreVolume(node);
  }, []);
  const historyCleared = useRef(false);
  const written = useRef(-1);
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
  useEffect(() => {
    const clear = () => {
      setResume(0);
      historyCleared.current = true;
      written.current = -1;
    };
    window.addEventListener("nupix:history-cleared", clear);
    return () => window.removeEventListener("nupix:history-cleared", clear);
  }, []);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    function restore() {
      if (!video || video.currentTime > 0) return;
      const at = resumePoint(clip.src, video.duration);
      const [route, params] = location.hash.split("?");
      if (
        at &&
        route === "#highlights/" + clip.matchId + "/" + highlightClipKey(clip) &&
        new URLSearchParams(params).get("resume") === "1"
      )
        video.currentTime = at;
      else if (at && !play) setResume(at);
    }
    // Cached media can already have metadata when the player mounts.
    const timer = video.readyState >= 1 ? window.setTimeout(restore, 0) : undefined;
    video.addEventListener("loadedmetadata", restore, { once: true });
    return () => {
      window.clearTimeout(timer);
      video.removeEventListener("loadedmetadata", restore);
    };
  }, [clip, play, attempt]);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <div className="clip-stage" data-ace={clip.kind === "ace"}>
        <video
          onLoadedMetadata={(e) => {
            const video = e.currentTarget;
            video.playbackRate = speed;
          }}
          onRateChange={(e) => {
            const rate = e.currentTarget.playbackRate;
            if (rates.includes(rate)) {
              setSpeed(rate);
              rememberRate(rate);
            }
          }}
          onTimeUpdate={(e) => {
            lightStage(e);
            const video = e.currentTarget;
            const tick = Math.floor(video.currentTime);
            if (!historyCleared.current && !video.paused && written.current !== tick) {
              written.current = tick;
              saveProgress(clip.src, video.currentTime, video.duration);
            }
          }}
          onPause={(e) => {
            const video = e.currentTarget;
            if (!historyCleared.current && started && !video.ended && video.currentTime > 0)
              saveProgress(clip.src, video.currentTime, video.duration);
          }}
          key={attempt}
          src={clip.src}
          poster={clip.posterSrc}
          autoPlay={play}
          ref={attach}
          onVolumeChange={(e) => rememberVolume(e.currentTarget)}
          onEnded={(e) => {
            if (!historyCleared.current)
              saveProgress(clip.src, e.currentTarget.duration, e.currentTarget.duration, true);
            if (canAdvance) setCount((current) => current || 3);
          }}
          controls
          onPlay={() => {
            setCount(0);
            historyCleared.current = false;
            setStarted(true);
            setResume(0);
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
          <div className="clip-intro">
            <small>
              {clip.score && scoreLabel(clip.score) + " · "}Round {clip.round} · {highlightTitle(clip)}
            </small>
            <b>{clip.player}</b>
          </div>
        )}
      </div>
      <div className="clip-speed">
        <label>
          Playback speed{" "}
          <select
            value={speed}
            onChange={(e) => {
              const rate = Number(e.target.value);
              setSpeed(rate);
              rememberRate(rate);
              if (videoRef.current) videoRef.current.playbackRate = rate;
            }}
          >
            {rates.map((rate) => (
              <option key={rate} value={rate}>
                {rate}×
              </option>
            ))}
          </select>
        </label>
        {resume > 0 && !started && !failed && (
          <button
            className="surface-button"
            onClick={() => {
              const video = videoRef.current;
              if (video) {
                video.currentTime = resume;
                void video.play().catch(() => setResume(0));
              }
            }}
          >
            Resume at {resume.toFixed(1)}s
          </button>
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
