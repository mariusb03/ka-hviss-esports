export type PlaybackSpeed = 0.5 | 1 | 2;
export type ClipBounds = { startMs: number; endMs: number };

export type PlaybackState = {
  ms: number;
  playing: boolean;
  countdown: number;
  clipEnd?: number;
};

export function initialPlayback(
  end: number,
  highlight?: ClipBounds,
  startMs?: number,
  autoStart = false,
): PlaybackState {
  return {
    ms: Math.min(end, highlight?.startMs ?? startMs ?? 0),
    playing: Boolean(highlight || autoStart),
    countdown: 0,
    clipEnd: highlight?.endMs,
  };
}

export function isPlaying(state: PlaybackState, end: number) {
  return state.playing && state.ms < Math.min(end, state.clipEnd ?? end);
}

export function shouldChainRound(state: PlaybackState, end: number, chain: boolean, highlight: boolean) {
  return chain && !highlight && state.playing && state.ms >= end;
}

type PlaybackAction =
  | { type: "tick"; elapsed: number; speed: PlaybackSpeed; stopAt: number }
  | { type: "toggle"; end: number }
  | { type: "seek"; ms: number; end: number }
  | { type: "jump"; offset: number; end: number }
  | { type: "pause"; cancelCountdown?: boolean }
  | { type: "toggle-countdown" }
  | { type: "countdown-tick" };

export function playbackTransition(state: PlaybackState, action: PlaybackAction): PlaybackState {
  switch (action.type) {
    case "tick": {
      if (!state.playing || state.ms >= action.stopAt) return state;
      const ms = Math.min(action.stopAt, state.ms + action.elapsed * action.speed);
      return ms === state.ms ? state : { ...state, ms };
    }
    case "toggle": {
      const active = isPlaying(state, action.end);
      return {
        ms: state.ms >= action.end ? 0 : state.ms,
        playing: !active,
        clipEnd: active ? state.clipEnd : undefined,
        countdown: 0,
      };
    }
    case "seek":
      return { ms: Math.min(action.end, action.ms), playing: false, countdown: 0 };
    case "jump":
      return action.offset < 0
        ? { ...state, ms: Math.max(0, state.ms + action.offset) }
        : { ...state, ms: Math.min(action.end, state.ms + action.offset), countdown: 0 };
    case "pause":
      return { ...state, playing: false, countdown: action.cancelCountdown ? 0 : state.countdown };
    case "toggle-countdown":
      return { ...state, countdown: state.countdown ? 0 : 3 };
    case "countdown-tick":
      if (!state.countdown) return state;
      return { ...state, countdown: state.countdown - 1, playing: state.countdown === 1 || state.playing };
  }
}
