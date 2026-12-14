import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { normalizePath, type Plugin } from "vite";
import { buildExtraLeaders, formatExtraStat, performanceMetrics } from "../src/data/extra-match-stats.ts";
import { mergeStatHistory, type ArchivedStatMatch } from "../src/data/match-stat-history.ts";
import { players } from "../src/data/players.ts";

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

// Send only the saved totals and leaders to Home. Full history stays lazy on Leaderboards.
export function dashboardArchivePlugin(): Plugin {
  const moduleId = "virtual:nupix-dashboard-archive";
  const resolvedId = "\0" + moduleId;
  let directory: string;
  return {
    name: "nupix-dashboard-archive",
    configResolved(config) {
      directory = posix.join(normalizePath(config.root), "src/data/stat-history");
    },
    resolveId(id) {
      if (id === moduleId) return resolvedId;
    },
    // Vite dev resolves watched paths as imports. Track files only and handle membership changes here.
    hotUpdate({ type, file, modules }) {
      if (type === "update" || !file.endsWith(".json") || posix.dirname(normalizePath(file)) !== directory) return;
      const preview = this.environment.moduleGraph.getModuleById(resolvedId);
      if (preview && !modules.includes(preview)) return [...modules, preview];
    },
    load(id) {
      if (id !== resolvedId) return;
      const archive = readdirSync(directory)
        .filter((file) => file.endsWith(".json"))
        .sort()
        .flatMap((file) => {
          const path = posix.join(directory, file);
          this.addWatchFile(path);
          return JSON.parse(readFileSync(path, "utf8")) as ArchivedStatMatch[];
        });
      return "export default " + JSON.stringify(archivePreview(archive));
    },
  };
}
