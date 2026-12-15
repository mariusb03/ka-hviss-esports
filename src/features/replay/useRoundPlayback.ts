import { useEffect, useReducer, useState } from "react";
import {
  initialPlayback,
  isPlaying,
  playbackTransition,
  shouldChainRound,
  type ClipBounds,
  type PlaybackSpeed,
} from "./playback-state";

export function useRoundPlayback({
  end,
  highlight,
  startMs,
  autoStart,
  chain,
  advance,
}: {
  end: number;
  highlight?: ClipBounds;
  startMs?: number;
  autoStart: boolean;
  chain: boolean;
  advance?: () => void;
}) {
  const [state, dispatch] = useReducer(playbackTransition, undefined, () =>
    initialPlayback(end, highlight, startMs, autoStart),
  );
  const [speed, setSpeed] = useState<PlaybackSpeed>(() => {
    try {
      const saved = Number(sessionStorage.getItem("nu:speed"));
      if (saved === 0.5 || saved === 1 || saved === 2) return saved;
    } catch {
      /* optional */
    }
    return 1;
  });
  const { ms, countdown, clipEnd } = state;
  const stopAt = Math.min(end, clipEnd ?? end);
  const active = isPlaying(state, end);
  const shouldAdvance = shouldChainRound(state, end, chain, Boolean(highlight));

  useEffect(() => {
    if (!countdown) return;
    const timer = setTimeout(() => dispatch({ type: "countdown-tick" }), 700);
    return () => clearTimeout(timer);
  }, [countdown]);

  useEffect(() => {
    if (!active) return;
    let previous = performance.now();
    function frame(now: number) {
      dispatch({ type: "tick", elapsed: now - previous, speed, stopAt });
      previous = now;
      request = requestAnimationFrame(frame);
    }
    let request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  }, [active, speed, stopAt]);

  useEffect(() => {
    if (!advance || !shouldAdvance) return;
    const timer = setTimeout(advance, 900);
    return () => clearTimeout(timer);
  }, [advance, shouldAdvance, ms, end]);

  return {
    ms,
    active,
    countdown,
    clipEnd,
    stopAt,
    speed,
    setSpeed,
    toggle: () => dispatch({ type: "toggle", end }),
    toggleCountdown: () => dispatch({ type: "toggle-countdown" }),
    seek: (ms: number) => dispatch({ type: "seek", ms, end }),
    jump: (offset: number) => dispatch({ type: "jump", offset, end }),
    pause: (cancelCountdown = false) => dispatch({ type: "pause", cancelCountdown }),
  };
}
