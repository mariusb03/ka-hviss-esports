export const highlightKinds = {
  ace: "Aces", clutch: "Clutches", multikill: "Multikills", "one-tap": "One-taps", "no-scope": "No-scopes",
  "through-smoke": "Smoke kills", wallbang: "Wallbangs", knife: "Knife kills", grenade: "Utility kills",
} as const;
export const reverseKinds = {
  teamkill: "Team kills", "team-flash": "Team flashes", "self-flashed": "Self-flash deaths", "fall-death": "Fall deaths",
  "self-elimination": "Self-eliminations", knifed: "Knifed", tased: "Tased", "dry-fire": "Empty magazine", whiff: "Big whiffs",
  "failed-clutch": "Failed clutches",
} as const;
export type HighlightKind = keyof typeof highlightKinds;
export type ReverseKind = keyof typeof reverseKinds;
export type ClipKind = HighlightKind | ReverseKind;
export type WhiffStats = { shots: number; hits: number };

export type ReplayVideo = {
  round: number;
  name: string;
  player?: string;
  poster?: boolean;
  kills: number;
  momentMs: number;
  kind?: ClipKind;
  clutch?: number;
  affected?: number;
  whiff?: WhiffStats;
  sequence?: number;
};

export const videoVersion = 3;
const reverseAdditions = ["whiff", "failed-clutch"] as const satisfies readonly ReverseKind[];
export const reverseScanVersion = 1 + reverseAdditions.length;
export function newReverseKinds(previousVersion = 1): readonly ReverseKind[] {
  return reverseAdditions.slice(Math.max(0, previousVersion - 1));
}

export type VideoManifest = {
  version: 2 | typeof videoVersion;
  clips: ReplayVideo[];
  reverseClips?: ReplayVideo[];
  reverseScanVersion?: number;
  previousClips?: ReplayVideo[];
  map?: string;
  finishedAt?: string;
  score?: string;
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
  const titles: Partial<Record<ClipKind, string>> = {
    ace: "Ace", "one-tap": "One-tap", "no-scope": "No-scope", "through-smoke": "Smoke kill",
    wallbang: "Wallbang", knife: "Knife kill", grenade: "Utility kill", teamkill: "Team kill",
    "team-flash": clip.affected ? `Flashed ${clip.affected} teammates` : "Team flash",
    "self-flashed": "Died while self-flashed", "fall-death": "Fall death", "self-elimination": "Self-elimination",
    knifed: "Got knifed", tased: "Got tased", "dry-fire": "Caught with an empty magazine",
    whiff: clip.whiff ? `Big whiff · ${clip.whiff.hits}/${clip.whiff.shots} shots hit` : "Big whiff",
  };
  const kills = clip.kills === 1 ? "1 kill" : `${clip.kills} kills`;
  const clutch = clip.clutch ? `1v${clip.clutch} clutch` : undefined;
  if (clip.kind === "clutch") return clutch ?? "Clutch";
  if (clip.kind === "failed-clutch") return [clutch ? `Failed ${clutch}` : "Failed clutch", kills].join(" · ");
  return [clip.kind && titles[clip.kind] || kills, clutch].filter(Boolean).join(" · ");
}

export function isReverseClip(clip: Pick<ReplayVideo, "kind">) {
  return clip.kind !== undefined && Object.hasOwn(reverseKinds, clip.kind);
}

export function clipMatchesKind(clip: ReplayVideo, kind: ClipKind) {
  if (kind === "clutch" && clip.clutch && !isReverseClip(clip)) return true;
  if (kind === "multikill" && !clip.kind) return clip.kills >= 2;
  return clip.kind === kind;
}
