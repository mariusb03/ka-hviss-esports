import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { motionVersion } from "../src/replay/review.ts";
import {
  highlightEditorialVersion,
  highlightPosterPath,
  highlightVideoPath,
  isReverseClip,
  reverseScanVersion,
  videoVersion,
} from "../src/replay/video-format.ts";
import { archiveMatchStats } from "./archive-match-stats.mjs";
const repository = "https://github.com/mariusb03/ka-hviss-esports.git";
const target = join("src", "replay", "published");
const motionTarget = join("public", "replay-data");
export const videoManifests = join("src", "replay", "video");
const matchPath = "[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}";
const generatedFiles = [
  /^src\/data\/stat-history\/\d{4}-\d{2}\.json$/,
  new RegExp(`^src/replay/(published|video)/${matchPath}\\.json$`),
  new RegExp(`^public/replay-data/${matchPath}/v\\d+/\\d+\\.json$`),
  new RegExp(`^public/highlight-videos/${matchPath}/v\\d+/round-\\d+(?:-\\d+){0,2}\\.(mp4|jpg)$`),
];
export function identifyMatch(game) {
  return {
    id: game.id,
    map: game.map_name,
    finishedAt: game.finished_at,
    score: game.team_scores?.length === 2 ? game.team_scores.map((team) => team.score).join("–") : "—",
  };
}

async function writeJson(path, data) {
  await writeFile(path + ".tmp", JSON.stringify(data) + "\n");
  await rename(path + ".tmp", path);
}

function assertGeneratedChanges(raw) {
  const entries = raw.split("\0");
  for (let i = 0; i < entries.length - 1; i += 2) {
    const [, mode, , , status] = entries[i].split(" ");
    const path = entries[i + 1];
    if (mode !== "100644" || !["A", "M"].includes(status) || !generatedFiles.some((rule) => rule.test(path))) {
      throw new Error(
        "Publisher found changes outside the generated assets. Review the checkout before retrying.",
      );
    }
  }
}

function pendingCommits(git, base, tip) {
  const commits = git("rev-list", "--parents", `${base}..${tip}`).trim();
  if (!commits) return false;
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
  }
  return true;
}

function assertCheckout(git) {
  if (
    git("remote", "get-url", "--all", "origin").trim() !== repository ||
    git("remote", "get-url", "--push", "--all", "origin").trim() !== repository ||
    git("branch", "--show-current").trim() !== "main"
  )
    throw new Error("Unexpected publisher checkout.");
}

function synchronize(git) {
  assertCheckout(git);
  git("fetch", "--no-recurse-submodules", "origin", "main");
  const base = git("rev-parse", "FETCH_HEAD").trim();
  let tip = git("rev-parse", "HEAD").trim();
  if (!pendingCommits(git, base, tip)) {
    if (tip !== base) git("merge", "--ff-only", base);
    return;
  }
  if (git("merge-base", base, tip).trim() !== base) {
    git("rebase", "--no-autostash", base);
    tip = git("rev-parse", "HEAD").trim();
    if (!pendingCommits(git, base, tip)) return;
  }
  git("push", "--no-follow-tags", "--recurse-submodules=no", "origin", `${tip}:refs/heads/main`);
}

function stagedChanges(git) {
  return git("diff", "--cached", "--raw", "--no-renames", "--ignore-submodules=none", "-z");
}

function commitStaged(git, message) {
  const changes = stagedChanges(git);
  if (!changes) return false;
  assertCheckout(git);
  assertGeneratedChanges(changes);
  git("commit", "-m", message);
  return true;
}

export async function preparePublisher(home, run, exists) {
  const work = join(home, "publisher");
  if (!(await exists(join(work, ".git")))) {
    run("git", ["clone", "--single-branch", "--branch", "main", "--depth", "1", repository, work]);
  }
  const git = (...args) => run("git", args, { cwd: work });
  const operations = [
    "MERGE_HEAD",
    "CHERRY_PICK_HEAD",
    "REVERT_HEAD",
    "rebase-merge",
    "rebase-apply",
    "sequencer",
  ];
  const active = await Promise.all(operations.map((name) => exists(join(work, ".git", name))));
  if (active.some(Boolean))
    throw new Error("Finish the in-progress Git operation in the publisher before retrying.");
  assertGeneratedChanges(stagedChanges(git));
  synchronize(git);
  if (commitStaged(git, "Resume interrupted Nupix asset publication")) synchronize(git);
  let snapshot;
  try {
    snapshot = await archiveMatchStats(work);
  } catch (error) {
    console.warn(`Could not update the stats archive: ${error.message.split("\n")[0]}`);
  }
  if (snapshot?.files.length) {
    git("add", "--", ...snapshot.files);
    if (commitStaged(git, "Save Nupix match stats")) synchronize(git);
  }

  return { work, git };
}

export async function publishedReviews({ work, git }) {
  const directory = join(work, target);
  await mkdir(directory, { recursive: true });
  const known = git("ls-tree", "-r", "--name-only", "HEAD", "--", target)
    .trim()
    .split("\n")
    .filter((f) => f.endsWith(".json"))
    .map((f) => basename(f, ".json"));
  const published = new Set();
  const statsPublished = new Set();
  for (const id of known) {
    const review = JSON.parse(await readFile(join(directory, id + ".json"), "utf8"));
    if (review.motionVersion === motionVersion) published.add(id);
    if (Array.isArray(review.matchStats)) statsPublished.add(id);
  }

  return { published, statsPublished };
}

export async function stageClips({ work, git }, game, rendered, { selections, previousClips, revisedClips }) {
  const existing = selections.manifest;
  const assets = [];
  for (const { clip, output, poster } of rendered) {
    const video = join("public", highlightVideoPath(game.id, clip));
    const image = join("public", highlightPosterPath(game.id, clip));
    await mkdir(join(work, dirname(video)), { recursive: true });
    await copyFile(output, join(work, `${video}.tmp`));
    await rename(join(work, `${video}.tmp`), join(work, video));
    await copyFile(poster, join(work, `${image}.tmp`));
    await rename(join(work, `${image}.tmp`), join(work, image));
    assets.push(video, image);
  }
  const newClips = rendered.map(({ clip }) => ({ ...clip, poster: true }));
  const newPositive = newClips.filter((clip) => !isReverseClip(clip));
  const newReverse = newClips.filter(isReverseClip);
  const manifest = join(videoManifests, `${game.id}.json`);
  await mkdir(join(work, videoManifests), { recursive: true });
  const metadata = {
    version: selections.positive ? videoVersion : existing.version,
    map: game.map_name,
    finishedAt: game.finished_at,
    score: identifyMatch(game).score,
    clips: selections.positive
      ? newPositive
      : [...revisedClips, ...newPositive.map((clip) => ({ ...clip, assetVersion: videoVersion }))],
    reverseClips: selections.reverse ? newReverse : [...existing.reverseClips, ...newReverse],
    reverseScanVersion: Math.max(existing?.reverseScanVersion ?? 0, reverseScanVersion),
    editorialVersion: highlightEditorialVersion,
    previousClips,
  };

  await writeJson(join(work, manifest), metadata);
  git("add", "--", manifest, ...assets);

  return newClips;
}

export async function stageStats({ work, git }, id, matchStats) {
  const path = join(target, id + ".json");
  const previous = JSON.parse(await readFile(join(work, path), "utf8"));
  await writeJson(join(work, path), { ...previous, matchStats });
  git("add", "--", path);
}

// Use match-local player identifiers and store large motion frames separately.
export async function stageReview({ work, git }, id, review) {
  const path = join(target, id + ".json");
  const identities = new Map();
  const localPlayer = (player) => {
    if (!identities.has(player.id)) identities.set(player.id, String(identities.size + 1));
    return { ...player, id: identities.get(player.id) };
  };
  const motionDir = join(motionTarget, id, `v${motionVersion}`);
  await mkdir(join(work, motionDir), { recursive: true });
  const rounds = [];
  const motionFiles = [];
  for (const { motion, ...round } of review.rounds) {
    round.duels = round.duels.map((duel) => ({
      ...duel,
      attacker: localPlayer(duel.attacker),
      victim: localPlayer(duel.victim),
    }));
    if (motion?.frames.some((frame) => frame.length > 1)) {
      const motionPath = join(motionDir, round.number + ".json");
      await writeJson(join(work, motionPath), motion);
      motionFiles.push(motionPath);
      round.hasMotion = true;
    }
    rounds.push(round);
  }
  if (!motionFiles.length) throw new Error("No player movement found.");

  await writeJson(join(work, path), { ...review, rounds });
  git("add", "--", path, ...motionFiles);
}

export async function publishStaged({ git }, publication, progress) {
  if (publication && stagedChanges(git))
    await progress("uploading", {
      match: publication,
      message: `Uploading ${publication.count} clips to Nupix.`,
    });
  if (!commitStaged(git, "Publish synced Nupix replays and highlights")) return false;
  if (publication) await progress("uploading", { pending: publication });
  synchronize(git);
  return true;
}
