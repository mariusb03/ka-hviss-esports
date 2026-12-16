import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { useResource } from "../../src/data/use-resource.ts";
import HighlightVideo from "../../src/features/highlights/HighlightVideo.tsx";
import { useRoundPlayback } from "../../src/features/replay/useRoundPlayback.ts";
import type { PublishedHighlight } from "../../src/replay/video-library.ts";

type Pending = {
  signal: AbortSignal;
  value: PromiseWithResolvers<string>;
};
type FixtureSource = "first" | "second" | "disabled";
declare global {
  interface Window {
    resourceCalls: Record<Exclude<FixtureSource, "disabled">, Pending[]>;
  }
}

window.resourceCalls = { first: [], second: [] };
function loader(source: keyof Window["resourceCalls"]) {
  return (signal: AbortSignal) => {
    const value = Promise.withResolvers<string>();
    window.resourceCalls[source].push({ signal, value });
    return value.promise;
  };
}
const loaders = { first: loader("first"), second: loader("second"), disabled: undefined };
const clip: PublishedHighlight = {
  name: "Test clip",
  player: "Test player",
  matchId: "fixture",
  src: "/fixture-highlight.webm",
  round: 1,
  kills: 2,
  momentMs: 1000,
  gameAudio: false,
};

function Resource({ source }: { source: FixtureSource }) {
  const resource = useResource(loaders[source]);
  return (
    <>
      <output>
        {resource.loading ? "Waiting for " + source : (resource.error?.message ?? resource.data ?? "Idle")}
      </output>
      <button onClick={resource.retry}>Retry resource</button>
    </>
  );
}

function Round({ advance }: { advance: () => void }) {
  const playback = useRoundPlayback({ end: 1200, autoStart: false, chain: true, advance });
  return (
    <>
      <output aria-label="Replay milliseconds">{Math.floor(playback.ms)}</output>
      <output aria-label="Replay countdown">{playback.countdown}</output>
      <button onClick={playback.toggle}>Play or pause round</button>
      <button onClick={playback.toggleCountdown}>Count in round</button>
    </>
  );
}

function Harness() {
  const [source, select] = useState<FixtureSource>("first");
  const [shown, show] = useState(true);
  const [autoplay, setAutoplay] = useState(true);
  const [renders, rerender] = useState(0);
  const [advances, advance] = useState(0);
  const [clipIndex, selectClip] = useState(0);
  const mode = new URLSearchParams(location.search).get("mode");
  return (
    <>
      <button onClick={() => show(!shown)}>{shown ? "Unmount fixture" : "Mount fixture"}</button>
      <button onClick={() => rerender((n) => n + 1)}>Rerender parent</button>
      <output aria-label="Parent renders">{renders}</output>
      <output aria-label="Advances">{advances}</output>
      {mode === "resource" && (
        <>
          <button onClick={() => select("first")}>First resource</button>
          <button onClick={() => select("second")}>Second resource</button>
          <button onClick={() => select("disabled")}>Disable resource</button>
          {shown && <Resource source={source} />}
        </>
      )}
      {mode === "video" && (
        <>
          <button onClick={() => setAutoplay(!autoplay)}>Toggle fixture autoplay</button>
          <button onClick={() => selectClip((n) => n + 1)}>Change fixture clip</button>
          <h1 id="active-highlight">Video fixture</h1>
          {shown && (
            <HighlightVideo
              key={clipIndex}
              clip={clipIndex === 0 ? clip : { ...clip, src: "/fixture-alternative.webm" }}
              advance={() => advance((n) => n + 1)}
              canAdvance={autoplay}
              play={false}
            />
          )}
        </>
      )}
      {mode === "round" && shown && <Round advance={() => advance((n) => n + 1)} />}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Harness />
  </StrictMode>,
);
