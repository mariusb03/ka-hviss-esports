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
import { publishingPullRequests, publishingRepository, recorderBranch } from "./publishing-pull-request.mjs";
const repository = `https://github.com/${publishingRepository}.git`;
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

function assertCheckout(git, branch = "main") {
  if (
    git("remote", "get-url", "--all", "origin").trim() !== repository ||
    git("remote", "get-url", "--push", "--all", "origin").trim() !== repository ||
    git("branch", "--show-current").trim() !== branch
  )
    throw new Error(`Unexpected publisher checkout. Verify origin and the ${branch} branch before retrying.`);
}

function fetchBranch(git, branch) {
  git("fetch", "--no-recurse-submodules", "origin", branch);
  return git("rev-parse", "FETCH_HEAD").trim();
}

function pushBranch(git, tip, branch) {
  git("push", "--no-follow-tags", "--recurse-submodules=no", "origin", `${tip}:refs/heads/${branch}`);
}

function synchronize(git) {
  assertCheckout(git);
  const base = fetchBranch(git, "main");
  let tip = git("rev-parse", "HEAD").trim();
  if (!pendingCommits(git, base, tip).length) {
    if (tip !== base) git("merge", "--ff-only", base);
    return;
  }
  if (git("merge-base", base, tip).trim() !== base) {
    git("rebase", "--no-autostash", base);
    tip = git("rev-parse", "HEAD").trim();
    if (!pendingCommits(git, base, tip).length) return;
  }
  pushBranch(git, tip, "main");
}

function advertisedRecorderHead(git) {
  const ref = `refs/heads/${recorderBranch}`;
  const refs = git("ls-remote", "--refs", "origin", ref).trim();
  if (!refs) return undefined;
  const [head, branch] = refs.split("\t");
  if (branch !== ref || !/^[a-f0-9]{40}$/.test(head))
    throw new Error("The remote recorder branch returned an unexpected reference.");
  return head;
}

function assertNoClosedBatch(requests, pending) {
  const merged = requests.closed.find((pull) => pull.merged && pending.includes(pull.head));
  if (merged)
    throw new Error(
      `Merged recorder pull request #${merged.number} needs reconciliation with main. Its commits are preserved.`,
    );
  const closed = requests.closed.find((pull) => pending.includes(pull.head));
  if (closed && !requests.open)
    throw new Error(
      `Recorder pull request #${closed.number} was closed without merging. Review or reopen it before retrying.`,
    );
}

async function synchronizePullRequest(git, pulls, onPublication) {
  assertCheckout(git, recorderBranch);
  const base = fetchBranch(git, "main");
  const remote = advertisedRecorderHead(git);
  if (remote && remote !== fetchBranch(git, `refs/heads/${recorderBranch}`))
    throw new Error("The remote recorder branch changed while fetching. Review and retry.");
  let tip = git("rev-parse", "HEAD").trim();
  let pending = pendingCommits(git, base, tip);
  const remotePending = remote && pendingCommits(git, base, remote).length;
  let requests = pulls.list();
  if (requests.open && requests.open.head !== remote)
    throw new Error("The open recorder pull request and remote branch differ. Review and retry.");
  if (remotePending && !pending.includes(remote))
    throw new Error("The remote recorder branch has unexpected commits. Inspect both tips before retrying.");
  assertNoClosedBatch(requests, pending);

  if (!pending.length) {
    if (tip !== base) git("merge", "--ff-only", base);
    return;
  }
  // Published PR commits stay intact. Rebase only a batch that has never been pushed.
  if (!remotePending && git("merge-base", base, tip).trim() !== base) {
    try {
      git("rebase", "--no-autostash", base);
    } catch (error) {
      throw new Error(
        "Recorder rebase stopped. The original batch is preserved. Inspect the pull-request checkout before retrying.",
        { cause: error },
      );
    }
    tip = git("rev-parse", "HEAD").trim();
    pending = pendingCommits(git, base, tip);
    if (!pending.length) return;
  }
  if (tip !== remote) {
    try {
      pushBranch(git, tip, recorderBranch);
    } catch (error) {
      throw new Error(
        "Recorder branch push failed. Local commits are preserved. Check the remote branch before retrying.",
        { cause: error },
      );
    }
  }
  if (tip !== remote || !requests.open) {
    await onPublication({
      state: "branch-pushed",
      head: tip,
      message: "Generated commits are on the recorder branch. Checking its publishing pull request.",
    });
    const priorOpen = requests.open;
    requests = pulls.list();
    if (priorOpen && requests.open?.number !== priorOpen.number)
      throw new Error("The recorder pull request changed during publication. Review it before retrying.");
    assertNoClosedBatch(requests, pending);
  }
  if (!requests.open && advertisedRecorderHead(git) !== tip)
    throw new Error("The recorder branch changed before pull request creation. Review and retry.");
  await onPublication(pulls.ensure(tip, requests.open));
}

function stagedChanges(git) {
  return git("diff", "--cached", "--raw", "--no-renames", "--ignore-submodules=none", "-z");
}

function commitStaged(git, message, branch) {
  const changes = stagedChanges(git);
  if (!changes) return false;
  assertCheckout(git, branch);
  assertGeneratedChanges(changes);
  git("commit", "-m", message);
  return true;
}

async function assertIdleGit(work, exists) {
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
}

export function recorderPublishingMode(value = "direct") {
  if (value !== "direct" && value !== "pull-request")
    throw new Error("KA_HVISS_PUBLISH_MODE must be direct or pull-request.");
  return value;
}

export async function preparePublisher(home, run, exists, { mode, onPublication = () => {} } = {}) {
  const pullRequest = recorderPublishingMode(mode) === "pull-request";
  const legacy = join(home, "publisher");
  const work = pullRequest ? join(home, "publisher-pr") : legacy;
  const branch = pullRequest ? recorderBranch : "main";
  const git = (...args) => run("git", args, { cwd: work });
  if (pullRequest && (await exists(legacy))) {
    const oldGit = (...args) => run("git", args, { cwd: legacy });
    try {
      await assertIdleGit(legacy, exists);
      assertCheckout(oldGit);
      if (
        oldGit("status", "--porcelain", "--untracked-files=all", "-z") ||
        oldGit("rev-list", "refs/remotes/origin/main..HEAD").trim()
      )
        throw new Error("The legacy checkout has pending work.");
    } catch (error) {
      throw new Error(
        "Resolve pending data or Git state in the direct publisher checkout before enabling pull-request mode.",
        { cause: error },
      );
    }
  }
  if (!(await exists(join(work, ".git")))) {
    const depth = pullRequest ? [] : ["--depth", "1"];
    run("git", ["clone", "--single-branch", "--branch", "main", ...depth, repository, work]);
    if (pullRequest) {
      assertCheckout(git);
      git("switch", "--create", branch);
    }
  }
  await assertIdleGit(work, exists);
  const pulls = pullRequest ? publishingPullRequests((cmd, args) => run(cmd, args, { cwd: work })) : undefined;
  const sync = pulls ? () => synchronizePullRequest(git, pulls, onPublication) : () => synchronize(git);
  assertGeneratedChanges(stagedChanges(git));
  if (
    pullRequest &&
    (git("diff", "--name-only", "--ignore-submodules=none", "-z") ||
      git("ls-files", "--others", "--exclude-standard", "-z"))
  )
    throw new Error("The recorder pull-request checkout has unstaged files. Review them before retrying.");
  await sync();
  if (commitStaged(git, "Resume interrupted Nupix asset publication", branch)) await sync();
  let snapshot;
  try {
    snapshot = await archiveMatchStats(work);
  } catch (error) {
    console.warn(`Could not update the stats archive: ${error.message.split("\n")[0]}`);
  }
  if (snapshot?.files.length) {
    git("add", "--", ...snapshot.files);
    if (commitStaged(git, "Save Nupix match stats", branch)) await sync();
  }

  return { work, git, branch, sync };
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

export async function publishStaged({ git, branch, sync = () => synchronize(git) }, publication, progress) {
  const pullRequest = branch === recorderBranch;
  if (publication && stagedChanges(git))
    await progress("uploading", {
      match: publication,
      message: pullRequest
        ? `Preparing ${publication.count} clips for the recorder pull request.`
        : `Uploading ${publication.count} clips to Nupix.`,
    });
  if (!commitStaged(git, "Publish synced Nupix replays and highlights", branch)) return false;
  if (publication && !pullRequest) await progress("uploading", { pending: publication });
  await sync();
  return true;
}
