import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { coveragePolicy } from "../coverage-policy.mjs";
import { isGeneratedArea, validateRecorderTree } from "../publishing-generated.mjs";
import { publishingRepository, publishingRepositoryId, recorderBranch } from "../publishing-pull-request.mjs";
import { commitId } from "../publishing-recovery.mjs";

const positive = (value) => Number.isSafeInteger(value) && value > 0;
const empty = (value) => Array.isArray(value) && value.length === 0;

export function qualityReportsPass(coverage, architecture) {
  if (
    !empty(coverage?.warnings) ||
    !empty(coverage?.inventory?.missing) ||
    !positive(coverage?.counts?.passed) ||
    !["failed", "cancelled", "skipped", "todo"].every((count) => coverage.counts[count] === 0) ||
    coverage.counts.tests !== coverage.counts.passed ||
    !["violations", "cycles", "unsupported", "unresolved"].every((key) => empty(architecture?.[key])) ||
    !positive(architecture.modules)
  )
    return false;
  const { runtime, measured } = coverage.inventory;
  if (
    !Array.isArray(runtime) ||
    !Array.isArray(measured) ||
    !runtime.length ||
    new Set(runtime).size !== runtime.length ||
    new Set(measured).size !== measured.length ||
    runtime.length !== measured.length ||
    !runtime.every((path) => typeof path === "string" && measured.includes(path))
  )
    return false;
  return Object.entries(coveragePolicy).every(([scope, thresholds]) =>
    Object.entries(thresholds).every(([metric, threshold]) => {
      const { covered, total, percent } = coverage[scope]?.[metric] ?? {};
      return (
        Number.isSafeInteger(covered) &&
        covered >= 0 &&
        positive(total) &&
        covered <= total &&
        percent === (100 * covered) / total &&
        percent >= threshold
      );
    }),
  );
}

export function publicationKind(git, event, synthetic, actor) {
  const pull = event.pull_request;
  const { sha: base } = pull?.base ?? {};
  const { sha: head } = pull?.head ?? {};
  if (
    event.repository?.id !== publishingRepositoryId ||
    event.repository.full_name !== publishingRepository ||
    pull?.base?.repo?.id !== publishingRepositoryId ||
    pull.base.ref !== "main" ||
    !positive(pull.number) ||
    ![base, head, synthetic].every(commitId) ||
    git("rev-list", "--parents", "-n", "1", synthetic).trim() !== `${synthetic} ${base} ${head}`
  )
    throw new Error("The workflow could not verify the pull request and its test merge.");
  const paths = git("diff", "--name-only", "--no-renames", "-z", base, synthetic).split("\0").filter(Boolean);
  const recorder = pull.head.ref === recorderBranch && pull.head.repo?.id === publishingRepositoryId;
  // Every path outside the generated namespaces is covered by default CODEOWNERS.
  if (!recorder && (!paths.length || paths.some((path) => !isGeneratedArea(path)))) return "ordinary";
  if (!recorder || !positive(actor) || pull.user?.id !== actor)
    throw new Error(
      "Generated-only pull requests require the configured recorder identity and publishing branch.",
    );
  if (!paths.length || paths.some((path) => !isGeneratedArea(path)))
    throw new Error("The recorder branch includes ordinary development changes.");
  return "recorder";
}

export function hasMediaSignature(path, bytes) {
  return path.endsWith(".mp4")
    ? bytes.length >= 12 && bytes.readUInt32BE(0) >= 12 && bytes.toString("ascii", 4, 8) === "ftyp"
    : path.endsWith(".jpg") && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

async function mediaHeader(head, path) {
  const child = spawn("git", ["cat-file", "blob", `${head}:${path}`], {
    stdio: ["ignore", "pipe", "ignore"],
    signal: AbortSignal.timeout(30_000),
  });
  child.on("error", (error) => child.stdout.destroy(error));
  try {
    // Read only the header, even when the rendered video is large.
    let bytes = Buffer.alloc(0);
    for await (const chunk of child.stdout) {
      bytes = Buffer.concat([bytes, chunk.subarray(0, 12 - bytes.length)]);
      if (bytes.length >= 12) break;
    }
    return bytes;
  } finally {
    child.kill();
  }
}

if (import.meta.main) {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", timeout: 120_000 });
  const read = (path) => JSON.parse(readFileSync(path, "utf8"));
  const event = read(process.env.GITHUB_EVENT_PATH);
  const synthetic = process.env.GITHUB_SHA;
  const kind = publicationKind(git, event, synthetic, Number(process.env.RECORDER_GITHUB_USER_ID));
  if (kind === "recorder") {
    const { head, base, number } = event.pull_request;
    if (git("rev-parse", "--is-shallow-repository").trim() === "true") {
      git("fetch", "--deepen=128", "--no-tags", "--no-recurse-submodules", "origin", `refs/pull/${number}/merge`);
      if (git("rev-parse", "FETCH_HEAD").trim() !== synthetic)
        throw new Error("The recorder test merge changed while fetching its commits. Wait for current CI.");
    }
    const files = validateRecorderTree(git, base.sha, head.sha, synthetic);
    for (const { path } of files.filter(({ path }) => path.startsWith("public/highlight-videos/"))) {
      if (!hasMediaSignature(path, await mediaHeader(head.sha, path)))
        throw new Error(`Invalid generated media signature: ${path}`);
    }
    const [coverage, architecture] = ["coverage.json", "architecture.json"].map((name) =>
      read(join(process.argv[2], name)),
    );
    if (!qualityReportsPass(coverage, architecture))
      throw new Error("Recorder publication is blocked by coverage, backend inventory, or architecture findings.");
  }
  appendFileSync(process.env.GITHUB_OUTPUT, `publication=${kind}\n`);
}
