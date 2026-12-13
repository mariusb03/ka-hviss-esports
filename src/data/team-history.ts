import { mergeStatHistory, type ArchivedStatMatch } from "./match-stat-history";

const historyFiles = import.meta.glob<ArchivedStatMatch[]>("./stat-history/*.json", { import: "default" });

async function liveHistory(signal: AbortSignal) {
  const response = await fetch("/api/matches?scope=leaderboards", {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  });
  if (!response.ok) throw new Error("Match history unavailable");
  const history: ArchivedStatMatch[] = await response.json();
  if (!Array.isArray(history)) throw new Error("Unexpected match history");
  return history;
}

export async function loadTeamHistory(signal: AbortSignal) {
  const [savedFiles, recent] = await Promise.all([
    Promise.allSettled(Object.values(historyFiles).map((read) => read())),
    liveHistory(signal).then(
      (history) => ({ ok: true, history }),
      () => ({ ok: false, history: [] }),
    ),
  ]);
  signal.throwIfAborted();
  const archive = savedFiles.flatMap((file) => (file.status === "fulfilled" ? file.value : []));
  if (!archive.length && !recent.ok) throw new Error("No saved or live history");
  return { archive, matches: mergeStatHistory(archive, recent.history), live: recent.ok };
}
