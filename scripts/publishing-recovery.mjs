import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const commitId = (value) => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
export const productionSite = "https://nupix.vercel.app";

export async function localPublicationJson(home, name) {
  try {
    return JSON.parse(await readFile(join(home, name), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw new Error(`Cannot read ${name}. Inspect the recorder's publication metadata before retrying.`, {
      cause: error,
    });
  }
}

export async function publicationHistory(home, isGeneratedFile) {
  const name = "publisher-publications.json";
  const stored = await localPublicationJson(home, name);
  const batches = stored === undefined ? [] : stored?.batches;
  const observed = stored?.observed;
  if (
    (stored !== undefined && stored?.version !== 1) ||
    (observed !== undefined &&
      (!Number.isSafeInteger(observed?.number) || observed.number < 1 || !commitId(observed.head))) ||
    !Array.isArray(batches) ||
    !batches.every(
      (batch) =>
        Number.isSafeInteger(batch?.number) &&
        batch.number > 0 &&
        commitId(batch.head) &&
        commitId(batch.merge) &&
        (batch.deployed === undefined || commitId(batch.deployed)) &&
        Array.isArray(batch.files) &&
        batch.files.length > 0 &&
        batch.files.every(
          (file) => typeof file?.path === "string" && isGeneratedFile(file.path) && commitId(file.blob),
        ) &&
        new Set(batch.files.map((file) => file.path)).size === batch.files.length,
    ) ||
    new Set(batches.map((batch) => batch.number)).size !== batches.length
  )
    throw new Error("Invalid publisher-publications.json. Preserve it and review the recorder's pending batches.");
  return {
    batches,
    observed,
    async save() {
      const path = join(home, name);
      await writeFile(path + ".tmp", JSON.stringify({ version: 1, batches, observed: this.observed }) + "\n");
      await rename(path + ".tmp", path);
    },
  };
}

export function containsPayload(git, revision, files) {
  for (let i = 0; i < files.length; i += 50) {
    const group = files.slice(i, i + 50);
    const tree = git("ls-tree", "-r", "-z", "--full-tree", revision, "--", ...group.map((file) => file.path));
    const entries = new Set(tree.split("\0"));
    if (!group.every((file) => entries.has(`100644 blob ${file.blob}\t${file.path}`))) return false;
  }
  return true;
}

export function isAncestor(git, older, newer) {
  return git("merge-base", older, newer).trim() === older;
}

export async function verifyPublication({
  batch,
  git,
  base,
  productionRevision,
  fetcher = fetch,
  signal = AbortSignal.timeout(15_000),
}) {
  try {
    const active = await productionRevision(signal);
    if (!active?.id || !commitId(active.revision)) return undefined;
    const { revision } = active;
    if (
      !isAncestor(git, batch.merge, revision) ||
      !isAncestor(git, revision, base) ||
      !containsPayload(git, revision, batch.files)
    )
      return undefined;
    const assets = batch.files.filter((file) => file.path.startsWith("public/"));
    if (assets.length > 256) return undefined;
    for (let i = 0; i < assets.length; i += 8) {
      const present = await Promise.all(
        assets.slice(i, i + 8).map(async ({ path }) => {
          const expected = path.endsWith(".mp4")
            ? "video/mp4"
            : path.endsWith(".jpg")
              ? "image/jpeg"
              : "application/json";
          const response = await fetcher(new URL(path.slice("public".length), productionSite), {
            method: "HEAD",
            redirect: "error",
            cache: "no-store",
            signal,
          });
          return response.status === 200 && response.headers.get("content-type")?.split(";")[0] === expected;
        }),
      );
      if (!present.every(Boolean)) return undefined;
    }
    const confirmed = await productionRevision(signal);
    if (confirmed?.id === active.id && confirmed.revision === revision) return revision;
  } catch {
    // Missing Git objects, unavailable deployment evidence and transient HTTP errors stay pending.
  }
}
