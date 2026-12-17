import { motionVersion } from "../src/replay/review.ts";
import { highlightPosterPath, highlightVideoPath, videoVersion } from "../src/replay/video-format.ts";
import { isAncestor } from "./publishing-recovery.mjs";

const matchPath = "[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}";
const generatedFiles = [
  /^src\/data\/stat-history\/\d{4}-(0[1-9]|1[0-2])\.json$/,
  new RegExp(`^src/replay/(published|video)/${matchPath}\\.json$`),
  new RegExp(`^public/replay-data/${matchPath}/v\\d+/\\d+\\.json$`),
  new RegExp(`^public/highlight-videos/${matchPath}/v\\d+/round-\\d+(?:-\\d+){0,2}\\.(mp4|jpg)$`),
];
export const isGeneratedFile = (path) => !/[\r\n]/.test(path) && generatedFiles.some((rule) => rule.test(path));
export const isGeneratedArea = (path) =>
  /^(src\/(data\/stat-history|replay\/(published|video))|public\/(replay-data|highlight-videos))\//.test(path);

export function assertGeneratedChanges(raw) {
  const entries = raw.split("\0");
  for (let i = 0; i < entries.length - 1; i += 2) {
    const [, mode, , , status] = entries[i].split(" ");
    const path = entries[i + 1];
    if (mode !== "100644" || !["A", "M"].includes(status) || !isGeneratedFile(path)) {
      throw new Error(
        "Publisher found changes outside the generated assets. Review the checkout before retrying.",
      );
    }
  }
}

export function netChanges(git, base, head) {
  const raw = git("diff", "--raw", "--no-abbrev", "--no-renames", "--ignore-submodules=none", "-z", base, head);
  assertGeneratedChanges(raw);
  const entries = raw.split("\0");
  const changes = [];
  for (let i = 0; i < entries.length - 1; i += 2) {
    const [, , , blob, status] = entries[i].split(" ");
    changes.push({ path: entries[i + 1], blob, status });
  }
  return changes;
}

export function pendingCommits(git, base, tip) {
  const commits = git("rev-list", "--parents", `${base}..${tip}`).trim();
  if (!commits) return [];
  const pending = [];
  for (const line of commits.split(/\r?\n/)) {
    const [commit, ...parents] = line.split(" ");
    if (parents.length !== 1) throw new Error("Publisher cannot retry a merge or root commit.");
    const changes = git(
      "diff-tree",
      "--no-commit-id",
      "-r",
      "--raw",
      "--no-renames",
      "--ignore-submodules=none",
      "-z",
      commit,
    );
    if (!changes) throw new Error("Publisher cannot retry an empty commit.");
    assertGeneratedChanges(changes);
    pending.push(commit);
  }
  return pending;
}

export function validateRecorderTree(git, base, head, synthetic) {
  if (
    !isAncestor(git, base, head) ||
    git("rev-list", "--parents", "-n", "1", synthetic).trim() !== `${synthetic} ${base} ${head}` ||
    git("rev-parse", `${synthetic}^{tree}`).trim() !== git("rev-parse", `${head}^{tree}`).trim() ||
    !pendingCommits(git, base, head).length
  )
    throw new Error("The PR is not an exact generated-only update of current main.");
  const changes = netChanges(git, base, head);
  if (!changes.length) throw new Error("The recorder PR has no generated payload.");
  validateGeneratedPayload(git, head, changes, base);
  return changes;
}

const positive = (value) => Number.isSafeInteger(value) && value > 0;
const natural = (value) => Number.isSafeInteger(value) && value >= 0;
const side = (value) => value === "CT" || value === "T";
const combatant = (player) => typeof player?.name === "string" && side(player.side);

function reviewRound(round) {
  return (
    positive(round?.number) &&
    (round.hasMotion === undefined || typeof round.hasMotion === "boolean") &&
    Array.isArray(round.duels) &&
    round.duels.every(
      (duel) =>
        Number.isFinite(duel?.seconds) &&
        typeof duel.weapon === "string" &&
        [duel.attacker, duel.victim].every((player) => combatant(player) && typeof player.id === "string"),
    )
  );
}

function manifestAssets(id, data) {
  if (![2, videoVersion].includes(data?.version) || !Array.isArray(data.clips))
    throw new Error("Invalid generated video manifest.");
  const assets = [];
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
        !natural(clip.kills) ||
        typeof clip.name !== "string" ||
        (clip.player !== undefined && typeof clip.player !== "string") ||
        (clip.sequence !== undefined && !positive(clip.sequence)) ||
        (clip.assetVersion !== undefined && clip.assetVersion !== videoVersion) ||
        (clip.poster !== undefined && typeof clip.poster !== "boolean")
      )
        throw new Error("Invalid generated clip identity.");
      assets.push(`public/${highlightVideoPath(id, clip, version)}`);
      if (clip.poster) assets.push(`public/${highlightPosterPath(id, clip, version)}`);
    }
  }
  return assets;
}

function archiveIds(match) {
  return [match.id, ...(match.previousIds ?? [])];
}

function checkArchive(data, month) {
  if (!Array.isArray(data)) throw new Error("Invalid generated match archive.");
  for (const match of data) {
    if (
      typeof match?.id !== "string" ||
      !match.id ||
      typeof match.key !== "string" ||
      !match.key ||
      !Number.isFinite(Date.parse(match.finishedAt)) ||
      new Date(match.finishedAt).toISOString().slice(0, 7) !== month ||
      (match.previousIds !== undefined &&
        (!Array.isArray(match.previousIds) ||
          !match.previousIds.every((alias) => typeof alias === "string" && alias.length > 0))) ||
      ["mode", "map"].some((key) => match[key] !== undefined && typeof match[key] !== "string") ||
      (match.teamScore !== undefined &&
        (!Array.isArray(match.teamScore) || match.teamScore.length !== 2 || !match.teamScore.every(natural))) ||
      !Array.isArray(match.stats) ||
      !match.stats.length
    )
      throw new Error("Invalid generated match archive.");
    const players = new Set();
    for (const row of match.stats) {
      if (
        typeof row?.steam64_id !== "string" ||
        !/^\d{17}$/.test(row.steam64_id) ||
        players.has(row.steam64_id) ||
        typeof row.name !== "string" ||
        !natural(row.initial_team_number) ||
        !Object.entries(row).every(
          ([key, value]) => key === "steam64_id" || key === "name" || Number.isFinite(value),
        )
      )
        throw new Error("Invalid generated archive player stats.");
      players.add(row.steam64_id);
    }
  }
}

function checkArchiveHistory(previous, next) {
  const byId = new Map();
  const keys = new Set();
  for (const match of next) {
    if (keys.has(match.key)) throw new Error("Duplicate generated archive match key.");
    keys.add(match.key);
    for (const id of archiveIds(match)) {
      if (byId.has(id)) throw new Error("Duplicate generated archive match identity.");
      byId.set(id, match);
    }
  }
  for (const old of previous) {
    const current = byId.get(old.id);
    if (
      !current ||
      !archiveIds(old).every((id) => byId.get(id) === current) ||
      ["mode", "map", "teamScore"].some((key) => old[key] && !current[key]) ||
      !old.stats.every((row) =>
        current.stats.some(
          (player) =>
            player.steam64_id === row.steam64_id &&
            (!row.name || player.name) &&
            (!row.initial_team_number || player.initial_team_number) &&
            Object.keys(row).every((key) => Object.hasOwn(player, key)),
        ),
      )
    )
      throw new Error("Generated archive would lose historical match or player data.");
  }
}

export function validateGeneratedPayload(git, head, changes, base) {
  const json = new Map();
  function read(path, revision = head) {
    const ref = `${revision}:${path}`;
    if (!json.has(ref)) {
      const size = Number(git("cat-file", "-s", ref).trim());
      if (!positive(size) || size > 900_000) throw new Error(`Generated JSON needs manual validation: ${path}`);
      try {
        json.set(ref, JSON.parse(git("show", ref)));
      } catch {
        throw new Error(`Invalid or unreadable generated JSON: ${path}`);
      }
    }
    return json.get(ref);
  }
  const references = new Set();
  const media = changes.filter(({ path }) => path.startsWith("public/highlight-videos/"));
  const previousArchives = [];
  let archiveChanged = false;
  for (const { path, status } of changes) {
    if (path.startsWith("public/highlight-videos/")) {
      if (status !== "A") throw new Error("Automatic publication cannot replace a recorded video or poster.");
      continue;
    }
    const data = read(path);
    const previous = status === "M" ? read(path, base) : undefined;
    const id = path.split("/")[3].replace(/\.json$/, "");
    if (path.startsWith("src/data/stat-history/")) {
      checkArchive(data, id);
      if (previous) previousArchives.push(...previous);
      archiveChanged = true;
    } else if (path.startsWith("src/replay/published/")) {
      if (
        typeof data?.map !== "string" ||
        !Array.isArray(data.rounds) ||
        !data.rounds.every(reviewRound) ||
        new Set(data.rounds.map((round) => round.number)).size !== data.rounds.length ||
        (data.matchStats !== undefined &&
          (!Array.isArray(data.matchStats) ||
            !data.matchStats.every((player) => typeof player?.name === "string" && side(player.initialSide))))
      )
        throw new Error("Invalid generated replay summary.");
      if (
        previous &&
        (previous.rounds.some(
          (round) =>
            !data.rounds.some(
              (current) =>
                current.number === round.number &&
                current.duels.length >= round.duels.length &&
                (!round.hasMotion || current.hasMotion === true),
            ),
        ) ||
          previous.matchStats?.some((player) => !data.matchStats?.some((current) => current.name === player.name)))
      )
        throw new Error("Generated replay summary would lose historical rounds or match stats.");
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
        status !== "A" ||
        version !== `v${motionVersion}` ||
        summary?.motionVersion !== motionVersion ||
        !summary.rounds?.some((row) => row?.number === round && row.hasMotion === true) ||
        !Array.isArray(data?.players) ||
        !data.players.every(combatant) ||
        !Array.isArray(data.frames) ||
        !data.frames.length ||
        !data.frames.every(
          (frame) =>
            Array.isArray(frame) &&
            Number.isFinite(frame[0]) &&
            frame
              .slice(1)
              .every(
                (position) =>
                  Array.isArray(position) &&
                  position.length === 4 &&
                  natural(position[0]) &&
                  position[0] < data.players.length &&
                  position.every(Number.isFinite),
              ),
        )
      )
        throw new Error("Invalid or unreferenced generated replay motion.");
    } else {
      const assets = new Set(manifestAssets(id, data));
      if (previous && !manifestAssets(id, previous).every((path) => assets.has(path)))
        throw new Error("Generated video manifest would lose historical clips or posters.");
      for (const path of assets) references.add(path);
    }
  }
  if (archiveChanged) {
    const archives = git("ls-tree", "-r", "-z", "--name-only", head, "--", "src/data/stat-history")
      .split("\0")
      .filter(isGeneratedFile)
      .flatMap((path) => read(path));
    checkArchiveHistory(previousArchives, archives);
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
