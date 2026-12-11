export type HighlightKind = "ace" | "clutch" | "multikill" | "one-tap" | "no-scope" | "through-smoke" | "wallbang" | "knife" | "grenade";

export type ReplayVideo = {
  round: number;
  name: string;
  player?: string;
  poster?: boolean;
  kills: number;
  momentMs: number;
  kind?: HighlightKind;
  clutch?: number;
  sequence?: number;
};

export const videoVersion = 3;

export type VideoManifest = {
  version: 2 | typeof videoVersion;
  clips: ReplayVideo[];
  previousClips?: ReplayVideo[];
  map?: string;
  finishedAt?: string;
};

export function highlightVideoPath(id: string, clip: ReplayVideo, version: VideoManifest["version"] = videoVersion) {
  return `highlight-videos/${id}/v${version}/round-${version === 2 ? clip.round : highlightClipKey(clip)}.mp4`;
}

export function highlightPosterPath(id: string, clip: ReplayVideo, version?: VideoManifest["version"]) {
  return highlightVideoPath(id, clip, version).replace(/\.mp4$/, ".jpg");
}

export function highlightClipKey(clip: Pick<ReplayVideo, "round" | "momentMs" | "sequence">) {
  return `${clip.round}-${clip.momentMs}${clip.sequence ? `-${clip.sequence}` : ""}`;
}

export function highlightTitle(clip: ReplayVideo) {
  const titles: Partial<Record<HighlightKind, string>> = {
    ace: "Ace", "one-tap": "One-tap", "no-scope": "No-scope", "through-smoke": "Smoke kill",
    wallbang: "Wallbang", knife: "Knife kill", grenade: "Utility kill",
  };
  const kills = clip.kills === 1 ? "1 kill" : `${clip.kills} kills`;
  const clutch = clip.clutch ? `1v${clip.clutch} clutch` : undefined;
  if (clip.kind === "clutch") return clutch ?? "Clutch";
  return [clip.kind && titles[clip.kind] || kills, clutch].filter(Boolean).join(" · ");
}
