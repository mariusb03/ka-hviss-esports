import { mergeStatHistory, type ArchivedStatMatch } from "./match-stat-history";

const historyFiles = import.meta.glob<ArchivedStatMatch[]>("./stat-history/*.json", { import: "default" });

async function liveHistory(signal: AbortSignal) {
  const response = await fetch("/api/matches?scope=leaderboards", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  });
  if (!response.ok) throw new Error("Match history unavailable");
  const history: ArchivedStatMatch[] = await response.json();
  if (!Array.isArray(history)) throw new Error("Unexpected match history");
  return { history, partial: response.headers.get("X-Nupix-History") === "partial" };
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
      () => ({ ok: false, history: [], partial: false }),
    ),
  ]);
  signal.throwIfAborted();
  const archive = savedFiles.flatMap((file) => (file.status === "fulfilled" ? file.value : []));
  if (!archive.length && !recent.ok) throw new Error("No saved or live history");
  const missingMonths = savedFiles.flatMap((file, index) =>
    file.status === "rejected" ? [months[index].slice("./stat-history/".length, -".json".length)] : [],
  );
  const coverage: HistoryCoverage = { missingMonths, partial: recent.partial };
  return {
    archive,
    matches: mergeStatHistory(archive, recent.history),
    live: recent.ok,
    coverage,
    incomplete: coverage.partial || missingMonths.length > 0,
  };
}
