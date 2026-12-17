import { motionVersion } from "../src/replay/review.ts";
import { highlightPosterPath, highlightVideoPath, videoVersion } from "../src/replay/video-format.ts";

const positive = (value) => Number.isSafeInteger(value) && value > 0;
const natural = (value) => Number.isSafeInteger(value) && value >= 0;

export function validateGeneratedPayload(git, head, changes) {
  const json = new Map();
  function read(path) {
    if (!json.has(path)) {
      const ref = `${head}:${path}`;
      const size = Number(git("cat-file", "-s", ref).trim());
      if (!positive(size) || size > 900_000) throw new Error(`Generated JSON needs manual validation: ${path}`);
      try {
        json.set(path, JSON.parse(git("show", ref)));
      } catch {
        throw new Error(`Invalid or unreadable generated JSON: ${path}`);
      }
    }
    return json.get(path);
  }
  const references = new Set();
  const media = changes.filter(({ path }) => path.startsWith("public/highlight-videos/"));
  for (const { path, status } of changes) {
    if (path.startsWith("public/highlight-videos/")) {
      if (status !== "A") throw new Error("Automatic publication cannot replace a recorded video or poster.");
      continue;
    }
    const data = read(path);
    const id = path.split("/")[3].replace(/\.json$/, "");
    if (path.startsWith("src/data/stat-history/")) {
      if (
        !Array.isArray(data) ||
        !data.every(
          (match) =>
            typeof match?.id === "string" &&
            typeof match.key === "string" &&
            Number.isFinite(Date.parse(match.finishedAt)) &&
            Array.isArray(match.stats),
        )
      )
        throw new Error("Invalid generated match archive.");
    } else if (path.startsWith("src/replay/published/")) {
      if (
        typeof data?.map !== "string" ||
        !Array.isArray(data.rounds) ||
        !data.rounds.every((round) => positive(round?.number) && Array.isArray(round.duels)) ||
        (data.matchStats !== undefined && !Array.isArray(data.matchStats))
      )
        throw new Error("Invalid generated replay summary.");
      for (const round of data.rounds) {
        if (round.hasMotion) {
          if (![1, 2, motionVersion].includes(data.motionVersion))
            throw new Error("Unknown replay motion version.");
          references.add(`public/replay-data/${id}/v${data.motionVersion}/${round.number}.json`);
        }
      }
    } else if (path.startsWith("public/replay-data/")) {
      const [, , match, version, filename] = path.split("/");
      const round = Number(filename.slice(0, -5));
      const summary = read(`src/replay/published/${match}.json`);
      if (
        version !== `v${motionVersion}` ||
        summary?.motionVersion !== motionVersion ||
        !summary.rounds?.some((row) => row?.number === round && row.hasMotion === true) ||
        !Array.isArray(data?.players) ||
        !Array.isArray(data.frames) ||
        !data.frames.length ||
        !data.frames.every((frame) => Array.isArray(frame) && Number.isFinite(frame[0]))
      )
        throw new Error("Invalid or unreferenced generated replay motion.");
    } else {
      if (![2, videoVersion].includes(data?.version) || !Array.isArray(data.clips))
        throw new Error("Invalid generated video manifest.");
      for (const [list, version] of [
        [data.clips, data.version],
        [data.reverseClips, videoVersion],
        [data.previousClips, 2],
      ]) {
        if (list === undefined) continue;
        if (!Array.isArray(list)) throw new Error("Invalid generated clip list.");
        for (const clip of list) {
          if (
            !positive(clip?.round) ||
            !natural(clip.momentMs) ||
            (clip.sequence !== undefined && !positive(clip.sequence)) ||
            (clip.assetVersion !== undefined && clip.assetVersion !== videoVersion) ||
            (clip.poster !== undefined && typeof clip.poster !== "boolean")
          )
            throw new Error("Invalid generated clip identity.");
          references.add(`public/${highlightVideoPath(id, clip, version)}`);
          if (clip.poster) references.add(`public/${highlightPosterPath(id, clip, version)}`);
        }
      }
    }
  }
  if (!media.every(({ path }) => references.has(path))) throw new Error("Unreferenced generated video or poster.");
  const paths = [...references];
  for (let i = 0; i < paths.length; i += 40) {
    const group = paths.slice(i, i + 40);
    const tree = git("ls-tree", "-r", "-z", "--full-tree", head, "--", ...group);
    const regular = new Set(
      tree
        .split("\0")
        .filter((entry) => entry.startsWith("100644 blob "))
        .map((entry) => entry.split("\t")[1]),
    );
    if (!group.every((path) => regular.has(path)))
      throw new Error("A generated manifest references missing or nonregular assets.");
  }
}
