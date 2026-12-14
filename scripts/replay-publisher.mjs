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
import { archiveMatchStats, archivePath } from "./archive-match-stats.mjs";
const repository = "https://github.com/mariusb03/ka-hviss-esports.git";
const target = join("src", "replay", "published");
const motionTarget = join("public", "replay-data");
export const videoManifests = join("src", "replay", "video");
const videoTarget = join("public", "highlight-videos");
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

export async function preparePublisher(home, run, exists) {
  const work = join(home, "publisher");
  if (!(await exists(join(work, ".git")))) {
    run("git", ["clone", "--single-branch", "--branch", "main", "--depth", "1", repository, work]);
  }
  const git = (...args) => run("git", args, { cwd: work });
  if (
    git("remote", "get-url", "origin").trim() !== repository ||
    git("branch", "--show-current").trim() !== "main"
  )
    throw new Error("Unexpected publisher checkout.");
  git("pull", "--rebase", "--autostash", "origin", "main");
  // Retry a previous local commit if the network failed during publication.
  if (git("rev-list", "origin/main..HEAD").trim()) git("push", "origin", "main");
  try {
    const snapshot = await archiveMatchStats(work);
    if (snapshot.changed) {
      git("add", "--", archivePath);
      if (git("diff", "--cached", "--name-only", "--", archivePath).trim()) {
        git("commit", "-m", "Save Nupix match stats", "--", archivePath);
        git("pull", "--rebase", "--autostash", "origin", "main");
        git("push", "origin", "main");
      }
    }
  } catch (error) {
    console.warn(`Could not update the stats archive: ${error.message.split("\n")[0]}`);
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
  for (const { clip, output, poster } of rendered) {
    const video = join("public", highlightVideoPath(game.id, clip));
    const image = join("public", highlightPosterPath(game.id, clip));
    await mkdir(join(work, dirname(video)), { recursive: true });
    await copyFile(output, join(work, `${video}.tmp`));
    await rename(join(work, `${video}.tmp`), join(work, video));
    await copyFile(poster, join(work, `${image}.tmp`));
    await rename(join(work, `${image}.tmp`), join(work, image));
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
  const assets = newClips.length ? [dirname(join("public", highlightVideoPath(game.id, newClips[0])))] : [];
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
  for (const round of review.rounds)
    for (const duel of round.duels)
      for (const p of [duel.attacker, duel.victim]) {
        if (!identities.has(p.id)) identities.set(p.id, String(identities.size + 1));
        p.id = identities.get(p.id);
      }
  const motionDir = join(motionTarget, id, `v${motionVersion}`);
  await mkdir(join(work, motionDir), { recursive: true });
  for (const round of review.rounds) {
    if (!round.motion?.frames.some((frame) => frame.length > 1)) {
      delete round.motion;
      continue;
    }
    const motionPath = join(work, motionDir, round.number + ".json");

    await writeJson(motionPath, round.motion);
    round.hasMotion = true;
    delete round.motion;
  }
  if (!review.rounds.some((round) => round.hasMotion)) throw new Error("No player movement found.");

  await writeJson(join(work, path), review);
  git("add", "--", path, motionDir);
}

export async function publishStaged({ work, git }, run, publication, progress) {
  const publishPaths = [target, motionTarget, videoManifests, videoTarget];
  if (git("diff", "--cached", "--name-only", "--", ...publishPaths).trim()) {
    const staged = git("diff", "--cached", "--name-only", "-z", "--", ...publishPaths)
      .split("\0")
      .filter(Boolean);
    if (publication)
      await progress("uploading", {
        match: publication,
        message: `Uploading ${publication.count} clips to Nupix.`,
      });
    run(
      "git",
      [
        "commit",
        "-m",
        "Publish synced Nupix replays and highlights",
        "--pathspec-from-file=-",
        "--pathspec-file-nul",
      ],
      {
        cwd: work,
        input: staged.join("\0") + "\0",
      },
    );
    if (publication) await progress("uploading", { pending: publication });
    git("pull", "--rebase", "--autostash", "origin", "main");
    git("push", "origin", "main");

    return true;
  }
  return false;
}
