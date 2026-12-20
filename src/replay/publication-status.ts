import { canRecordHighlight } from "./video-format.ts";

type Publication = {
  replay: boolean;
  count: number;
  scanned: boolean;
  mode?: string;
  finishedAt?: string;
};

// The site sees published artifacts only. Local recorder activity stays on Windows.
export function publicationStatus({ replay, count, scanned, mode, finishedAt }: Publication) {
  const outsideMode = !!mode && !mode.startsWith("matchmaking");
  const dated = Number.isFinite(Date.parse(finishedAt ?? ""));
  const historical = dated && !canRecordHighlight(finishedAt);
  const canRequest = !!mode && !outsideMode && dated && !historical;
  const replayLabel = replay
    ? "Replay ready"
    : count
      ? "Clips only"
      : scanned
        ? "Scanned without replay"
        : outsideMode
          ? "Manual import"
          : historical
            ? "Before auto-recording"
            : canRequest
              ? "No published demo"
              : "Unknown coverage";
  const clipLabel = count
    ? count + " " + (count === 1 ? "clip" : "clips") + " ready"
    : scanned
      ? "Scanned · no clips currently listed"
      : outsideMode
        ? "Automatic clips unavailable"
        : historical
          ? "Outside automatic recording"
          : !canRequest
            ? "Recording eligibility unknown"
            : replay
              ? "No published scan"
              : "No published clips";
  const guidance = replay
    ? "Open the published 2D replay."
    : outsideMode
      ? "Steam sync does not cover this mode. Import a demo to review it locally."
      : historical
        ? "This match predates automatic recording. Import the demo for local review."
        : canRequest
          ? "Check Steam access on the recorder PC or add a teammate’s match code."
          : "No replay is published. You can still import the demo locally.";
  return { replayLabel, clipLabel, guidance, canRequest };
}
