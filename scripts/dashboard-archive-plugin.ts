import { clipRuntimes } from "./clip-runtimes.ts";
import { verifiedScores } from "../src/replay/verified-scores.ts";
import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { normalizePath, type Plugin } from "vite";
import { clipPreview, type DigestClip, type DigestClips } from "../src/data/dashboard.ts";
import { buildExtraLeaders, formatExtraStat, performanceMetrics } from "../src/data/extra-match-stats.ts";
import { mergeStatHistory, type ArchivedStatMatch } from "../src/data/match-stat-history.ts";
import { players } from "../src/data/players.ts";
import { orderedHighlights } from "../src/replay/video-library.ts";
import {
  isReverseClip,
  highlightClipKey,
  highlightTitle,
  type ReplayVideo,
  type VideoManifest,
} from "../src/replay/video-format.ts";

export function archivePreview(archive: ArchivedStatMatch[]) {
  const roster = new Map(players.map(({ steamId, name }) => [steamId, name]));
  const { matchCount, rankings } = buildExtraLeaders(mergeStatHistory(archive, []), new Map(), roster);
  const leaders = performanceMetrics.flatMap((metric) => {
    if (!["adr", "big-rounds", "aces"].includes(metric.id)) return [];
    const first = rankings.get(metric.id)?.filter((row) => row.rank === 1);
    if (!first?.length) return [];
    return [
      {
        label: metric.label,
        names: first.map((row) => row.name).join(", "),
        value: formatExtraStat(first[0].value, metric.unit),
      },
    ];
  });
  return { matchCount, leaders };
}

export function dashboardClips(manifests: [string, ReplayVideo | VideoManifest][]) {
  const library = orderedHighlights(manifests);
  function preview(reverse: boolean) {
    const { count, latest } = clipPreview(library, reverse);
    return {
      count,
      latest: latest && {
        posterSrc: latest.posterSrc,
        title: (latest.player || latest.name) + " · " + highlightTitle(latest),
        map: latest.map,
        round: latest.round,
      },
    };
  }
  // The library keeps clips from each manifest together, including ties between matches.
  const matches = new Map<string, DigestClip[]>();
  const moments: Record<
    string,
    { posterSrc: string | undefined; title: string; map: string | undefined; round: number; href: string }
  > = {};
  for (const clip of library) {
    if (!moments[clip.matchId] && !isReverseClip(clip))
      moments[clip.matchId] = {
        posterSrc: clip.posterSrc,
        title: (clip.player || clip.name) + " · " + highlightTitle(clip),
        map: clip.map,
        round: clip.round,
        href: "#highlights/" + clip.matchId + "/" + highlightClipKey(clip) + "?match=" + clip.matchId,
      };
    const entries = matches.get(clip.matchId) ?? [];
    const prefix = "/highlight-videos/" + clip.matchId;
    entries.push({
      file: clip.src.slice(prefix.length),
      key: highlightClipKey(clip),
      title: clip.player + " · " + highlightTitle(clip),
    });
    matches.set(clip.matchId, entries);
  }
  const digestClips: DigestClips = [...matches];
  return { moments, highlights: preview(false), reverse: preview(true), digestClips };
}

export type DashboardPreview = ReturnType<typeof archivePreview> & ReturnType<typeof dashboardClips>;

// Supply compact Home previews without shipping the original archive or clip manifests through the entry.
export function dashboardArchivePlugin(): Plugin {
  const moduleId = "virtual:nupix-dashboard-archive";
  const scoreId = "virtual:nupix-clip-scores";
  const resolvedId = "\0" + moduleId;
  let historyDirectory: string;
  let videoDirectory: string;
  let clipsDirectory: string;
  return {
    name: "nupix-dashboard-archive",
    configResolved(config) {
      const root = normalizePath(config.root);
      clipsDirectory = posix.join(root, "public/highlight-videos");
      historyDirectory = posix.join(root, "src/data/stat-history");
      videoDirectory = posix.join(root, "src/replay/video");
    },
    resolveId(id) {
      if (id === moduleId || id === scoreId) return "\0" + id;
    },
    // Vite dev resolves watched paths as imports. Track files only and handle membership changes here.
    hotUpdate({ type, file, modules }) {
      const directory = posix.dirname(normalizePath(file));
      if (
        type === "update" ||
        !file.endsWith(".json") ||
        (directory !== historyDirectory && directory !== videoDirectory)
      )
        return;
      const changed = [...modules];
      for (const id of [resolvedId, "\0" + scoreId]) {
        const entry = this.environment.moduleGraph.getModuleById(id);
        if (entry && !changed.includes(entry)) changed.push(entry);
      }
      if (changed.length !== modules.length) return changed;
    },
    load(id) {
      if (id !== resolvedId && id !== "\0" + scoreId) return;
      const files = (directory: string) =>
        readdirSync(directory)
          .filter((file) => file.endsWith(".json"))
          .sort()
          .map((file): [string, string] => {
            const path = posix.join(directory, file);
            this.addWatchFile(path);
            return [posix.basename(file, ".json"), readFileSync(path, "utf8")];
          });
      const archive = files(historyDirectory).flatMap(([, text]) => JSON.parse(text) as ArchivedStatMatch[]);
      if (id !== resolvedId)
        return (
          "export const runtimes = " +
          JSON.stringify(clipRuntimes(clipsDirectory)) +
          ";export default " +
          JSON.stringify(verifiedScores(archive))
        );
      const manifests = files(videoDirectory).map(([id, text]): [string, ReplayVideo | VideoManifest] => [
        id,
        JSON.parse(text),
      ]);
      return "export default " + JSON.stringify({ ...archivePreview(archive), ...dashboardClips(manifests) });
    },
  };
}
