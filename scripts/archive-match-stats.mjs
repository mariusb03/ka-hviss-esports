import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { mergeStatHistory } from "../src/data/match-stat-history.ts";
import { playerIds } from "../shared/players.ts";

export const archivePath = "src/data/stat-history";
const endpoint = "https://nupix.vercel.app/api/matches?scope=leaderboards";

export async function archiveMatchStats(work, fetcher = fetch) {
  const response = await fetcher(endpoint, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Match history returned HTTP ${response.status}.`);
  const snapshots = await response.json();
  const valid = Array.isArray(snapshots)
    ? snapshots.filter(
        (match) => match.key && Number.isFinite(Date.parse(match.finishedAt)) && Array.isArray(match.stats),
      )
    : [];
  if (!valid.length) {
    throw new Error("The match history feed has no complete snapshots.");
  }
  const current = valid.map((match) => ({
    ...match,
    stats: match.stats.filter((row) => playerIds.has(row.steam64_id)),
  }));
  const directory = join(work, archivePath);
  await mkdir(directory, { recursive: true });
  const files = await readdir(directory);
  const originals = new Map(
    await Promise.all(
      files
        .filter((file) => /^\d{4}-\d{2}\.json$/.test(file))
        .map(async (file) => [file, (await readFile(join(directory, file), "utf8")).replace(/\r\n/g, "\n")]),
    ),
  );
  const merged = mergeStatHistory(
    [...originals.values()].flatMap((content) => JSON.parse(content)),
    current,
  );
  const byMonth = new Map([...originals.keys()].map((file) => [file, []]));
  for (const match of merged) {
    const file = `${match.finishedAt.slice(0, 7)}.json`;
    const rows = byMonth.get(file) ?? [];
    rows.push(match);
    byMonth.set(file, rows);
  }
  const updatedFiles = [];
  for (const [name, matches] of byMonth) {
    const content = matches.length
      ? `[\n${matches.map((match) => JSON.stringify(match)).join(",\n")}\n]\n`
      : "[]\n";
    if (content === originals.get(name)) continue;
    const path = join(directory, name);
    await writeFile(path + ".tmp", content);
    await rename(path + ".tmp", path);
    updatedFiles.push(join(archivePath, name));
  }
  return { matches: merged.length, changed: updatedFiles.length, files: updatedFiles };
}

if (import.meta.main) {
  const { matches, changed } = await archiveMatchStats(process.cwd());
  console.log(JSON.stringify({ matches, changed }));
}
