export const highlightKinds = {
  ace: "Aces",
  clutch: "Clutches",
  multikill: "Multikills",
  "one-tap": "One-taps",
  "no-scope": "No-scopes",
  "through-smoke": "Smoke kills",
  wallbang: "Wallbangs",
  knife: "Knife kills",
  grenade: "Utility kills",
  "ninja-defuse": "Ninja defuses",
  "flash-setup": "Flash setups",
} as const;
export const reverseKinds = {
  teamkill: "Team kills",
  "team-flash": "Team flashes",
  "self-flashed": "Self-flash deaths",
  "fall-death": "Fall deaths",
  "self-elimination": "Self-eliminations",
  knifed: "Knifed",
  tased: "Tased",
  "dry-fire": "Empty magazine",
  whiff: "Big whiffs",
  "failed-clutch": "Failed clutches",
  collapse: "Lost advantages",
} as const;
export type HighlightKind = keyof typeof highlightKinds;
export type ReverseKind = keyof typeof reverseKinds;
export type ClipKind = HighlightKind | ReverseKind;
export type WhiffStats = { shots: number; hits: number };
export type HighlightContext = {
  opponents: number;
  teammates: number;
  swing?: number;
  underbuy?: boolean;
  won?: boolean;
  headshots?: number;
  late?: boolean;
  returnDefuse?: boolean;
  paceMs?: number;
  trades?: number;
  opening?: boolean;
  afterPlant?: boolean;
};

export type ReplayVideo = {
  round: number;
  name: string;
  player?: string;
  personalBonus?: number;
  poster?: boolean;
  kills: number;
  momentMs: number;
  kind?: ClipKind;
  clutch?: number;
  affected?: number;
  whiff?: WhiffStats;
  context?: HighlightContext;
  weapons?: string[];
  sourceSegments?: { startMs: number; endMs: number }[];
  singleShot?: boolean;
  assetVersion?: 3;
  sequence?: number;
};

export const videoVersion = 3;
export const highlightRecordingStart = "2026-12-12T00:00:00+01:00";
const recordingStart = Date.parse(highlightRecordingStart);

export function canRecordHighlight(finishedAt: string | undefined) {
  return finishedAt !== undefined && Date.parse(finishedAt) >= recordingStart;
}
export const highlightEditorialVersion = 1;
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
  editorialVersion?: number;
  previousClips?: ReplayVideo[];
  map?: string;
  finishedAt?: string;
  score?: string;
};

export function highlightVideoPath(
  id: string,
  clip: ReplayVideo,
  version: VideoManifest["version"] = videoVersion,
) {
  version = clip.assetVersion ?? version;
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
    ace: "Ace",
    "one-tap": "One-tap",
    "no-scope": "No-scope",
    "through-smoke": "Smoke kill",
    wallbang: "Wallbang",
    knife: "Knife kill",
    grenade: "Utility kill",
    collapse: "Team collapse · Lost from 90%+ odds",
    teamkill: "Team kill",
    "team-flash": clip.affected ? `Flashed ${clip.affected} teammates` : "Team flash",
    "self-flashed": "Died while self-flashed",
    "fall-death": "Fall death",
    "self-elimination": "Self-elimination",
    knifed: "Got knifed",
    tased: "Got tased",
    "dry-fire": "Caught with an empty magazine",
    whiff: clip.whiff ? `Big whiff · ${clip.whiff.hits}/${clip.whiff.shots} shots hit` : "Big whiff",
    "ninja-defuse": clip.affected
      ? `Ninja defuse · ${clip.affected} ${clip.affected === 1 ? "enemy" : "enemies"} alive`
      : "Ninja defuse",
    "flash-setup": clip.affected
      ? `Flash setup · ${clip.affected} ${clip.affected === 1 ? "kill" : "kills"} enabled`
      : "Flash setup",
  };
  const kills = clip.kills === 1 ? "1 kill" : `${clip.kills} kills`;
  const clutch = clip.clutch ? `1v${clip.clutch} clutch` : undefined;
  if (clip.kind === "clutch") return clutch ?? "Clutch";
  if (clip.kind === "failed-clutch") return [clutch ? `Failed ${clutch}` : "Failed clutch", kills].join(" · ");
  return [(clip.kind && titles[clip.kind]) || kills, clutch].filter(Boolean).join(" · ");
}

export function isReverseClip(clip: Pick<ReplayVideo, "kind">) {
  return clip.kind !== undefined && Object.hasOwn(reverseKinds, clip.kind);
}

export function clipMatchesKind(clip: ReplayVideo, kind: ClipKind) {
  if (kind === "clutch" && clip.clutch && !isReverseClip(clip)) return true;
  if (kind === "multikill" && !clip.kind) return clip.kills >= 2;
  return clip.kind === kind;
}

export function clipContextLabels(clip: ReplayVideo) {
  const labels: string[] = [];
  const ctx = clip.context;
  if (clip.personalBonus === 5) labels.push("Personal standout");
  if (ctx?.returnDefuse) labels.push("Mastermind · Last-second return");
  if (ctx?.swing != null && ctx.swing >= 35)
    labels.push(
      (ctx.won === false ? "Robbery" : ctx.won ? "Round thief" : "Round swing") +
        " · +" +
        ctx.swing +
        " pp (est.)",
    );
  if (ctx?.underbuy) labels.push("Economy upset");
  if (ctx && ctx.opponents - ctx.teammates >= 2) labels.push("Against the odds");
  if (ctx?.late && ctx.won) labels.push("Ice cold");
  if (clip.kind === "flash-setup") labels.push("Perfect setup");
  if (clip.context?.opening) labels.push("Opening kill");
  if (clip.context?.afterPlant) labels.push("After the plant");
  if (clip.context?.trades)
    labels.push(`${clip.context.trades} ${clip.context.trades === 1 ? "trade" : "trades"}`);
  if (clip.kills >= 2 && clip.context?.paceMs && clip.context.paceMs <= 10_000) {
    labels.push(`${clip.kills} kills in ${(clip.context.paceMs / 1000).toFixed(1)}s`);
  }
  return labels;
}
