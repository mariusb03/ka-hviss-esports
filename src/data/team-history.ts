import { historyUrl, readJsonResult } from "./http";
import { mergeStatHistory, type ArchivedStatMatch } from "./match-stat-history";

const historyFiles = import.meta.glob<ArchivedStatMatch[]>("./stat-history/*.json", { import: "default" });

// A fresh, no-store or partial response must never inherit a previous merge.
// The HTTP cache owns the lifetime of each complete response object.
const merged = new WeakMap<ArchivedStatMatch[], ArchivedStatMatch[]>();

async function liveHistory(signal: AbortSignal) {
  const { data: history, partial, until } = await readJsonResult<ArchivedStatMatch[]>(historyUrl, signal);
  if (!Array.isArray(history)) throw new Error("Unexpected match history");
  return { history, partial, until };
}

export type HistoryCoverage = { missingMonths: string[]; partial: boolean };

export type TeamHistory = Awaited<ReturnType<typeof loadTeamHistory>>;

export async function loadTeamHistory(signal: AbortSignal) {
  const months = Object.keys(historyFiles);
  const [savedFiles, recent] = await Promise.all([
    Promise.allSettled(
      months.map(async (path) => {
        const rows = await historyFiles[path]();
        if (!Array.isArray(rows)) throw new Error("Unexpected archive format");
        return rows;
      }),
    ),
    liveHistory(signal).then(
      (result) => ({ ok: true, ...result }),
      () => ({ ok: false, history: [], partial: false, until: 0 }),
    ),
  ]);
  signal.throwIfAborted();
  const archive = savedFiles.flatMap((file) => (file.status === "fulfilled" ? file.value : []));
  if (!archive.length && !recent.ok) throw new Error("No saved or live history");
  const missingMonths = savedFiles.flatMap((file, index) =>
    file.status === "rejected" ? [months[index].slice("./stat-history/".length, -".json".length)] : [],
  );
  const coverage: HistoryCoverage = { missingMonths, partial: recent.partial };
  const reusable = recent.ok && recent.until > Date.now() && !missingMonths.length && !recent.partial;
  const cached = reusable ? merged.get(recent.history) : undefined;
  const matches = cached ?? mergeStatHistory(archive, recent.history);
  if (reusable && !cached) merged.set(recent.history, matches);
  return {
    archive,
    matches,
    live: recent.ok,
    coverage,
    incomplete: coverage.partial || missingMonths.length > 0,
  };
}
