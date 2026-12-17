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
import { publishingEligibility } from "./publishing-quality.mjs";
import { mergeRecorderPublication } from "./publishing-auto-merge.mjs";
import { validateGeneratedPayload } from "./publishing-generated.mjs";
import {
  commitId,
  containsPayload,
  isAncestor,
  localPublicationJson,
  publicationHistory,
  verifyPublication,
} from "./publishing-recovery.mjs";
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
export const isGeneratedFile = (path) => generatedFiles.some((rule) => rule.test(path));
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
    if (mode !== "100644" || !["A", "M"].includes(status) || !isGeneratedFile(path)) {
      throw new Error(
        "Publisher found changes outside the generated assets. Review the checkout before retrying.",
      );
    }
  }
}

function netChanges(git, base, head) {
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

export function assertCheckout(git, branch = "main") {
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

async function reconcileMerge(git, pulls, listed, tip, base, history, onPublication) {
  const pull = pulls.detail(listed.number);
  if (
    pull.state !== "closed" ||
    !pull.merged ||
    !pull.confirmedMerge ||
    pull.head !== listed.head ||
    !commitId(pull.merge) ||
    !isAncestor(git, pull.merge, base)
  )
    throw new Error(
      "The merged recorder PR could not be reconciled with fetched main. The original batch is preserved.",
    );
  const previous = git("rev-parse", `${pull.merge}^`).trim();
  if (!git("rev-list", "--first-parent", `${previous}..${base}`).trim().split(/\r?\n/).includes(pull.merge))
    throw new Error("The recorder merge is outside the first-parent history of main. Preserve the checkout.");
  pendingCommits(git, previous, pull.head);
  const fork = git("merge-base", previous, pull.head).trim();
  const files = netChanges(git, fork, pull.head).map(({ path, blob }) => ({ path, blob }));
  if (!files.length || !containsPayload(git, pull.merge, files))
    throw new Error(
      "The merged recorder PR is missing expected generated content. The original batch is preserved.",
    );
  const recorded = history.batches.find((batch) => batch.number === pull.number);
  if (recorded && (recorded.head !== pull.head || recorded.merge !== pull.merge))
    throw new Error("The verified recorder merge identity changed. Review the original checkout.");
  if (!recorded) {
    history.batches.push({ number: pull.number, head: pull.head, merge: pull.merge, files });
    await history.save();
  }
  await onPublication({
    state: "merge-completed",
    number: pull.number,
    head: pull.head,
    merge: pull.merge,
    message: `Recorder PR #${pull.number} merged with its generated payload verified in main.`,
  });
  if (!isAncestor(git, pull.head, base)) {
    if (tip !== pull.head)
      throw new Error(
        "Local commits remain beyond the reconciled squash merge. Inspect the pending commits before retrying.",
      );
    if (stagedChanges(git)) throw new Error("Preserve the staged batch before reconciling the squash merge.");
    git("update-ref", `refs/recorder/reconciled/${pull.number}/${tip}`, tip);
    git("rebase", "--no-autostash", "--onto", base, tip);
  }
}

async function checkPublication(git, pulls, pull, base, readReview, machine = false) {
  const unavailable = (reason) => ({
    number: pull.number,
    head: pull.head,
    base,
    eligibility: "ci-pending",
    reason,
  });
  try {
    const actual = pulls.detail(pull.number);
    if (actual.state !== "open" || actual.head !== pull.head || actual.base !== base)
      return unavailable("The PR head or base changed. Recheck after synchronizing.");
    const ref = `refs/pull/${pull.number}/merge`;
    const merge = fetchBranch(git, ref);
    const parents = git("rev-list", "--parents", "-n", "1", merge).trim();
    const synthetic = parents === `${merge} ${base} ${pull.head}` ? merge : undefined;
    return await publishingEligibility({
      pull: actual,
      base,
      synthetic,
      pulls,
      readReview,
      machine,
      current() {
        const latest = pulls.detail(pull.number);
        return (
          latest.state === "open" &&
          latest.head === pull.head &&
          latest.base === base &&
          latest.draft === actual.draft &&
          advertisedRecorderHead(git) === pull.head &&
          fetchBranch(git, "main") === base &&
          fetchBranch(git, ref) === synthetic
        );
      },
    });
  } catch {
    return {
      ...unavailable("Current CI or GitHub metadata is unavailable. Review and retry."),
      eligibility: "ci-unavailable",
    };
  }
}

async function synchronizePullRequest(
  git,
  pulls,
  { onPublication, history, readReview, productionRevision, deploymentFetch, autoMerge },
) {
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
  const observed = requests.closed.find((pull) => pull.merged && pull.number === history.observed?.number);
  if (observed && observed.head !== history.observed.head && observed.head !== tip)
    throw new Error("The merged PR head differs from the recorded recorder head. Review it before reconciling.");
  const candidates = requests.closed.filter(
    (pull) =>
      pull.merged &&
      (pull.head === tip || (pull === observed && !history.batches.some((batch) => batch.number === pull.number))),
  );
  if (candidates.length > 1) throw new Error("Multiple merged PRs claim the recorder head. Review the checkout.");
  const [merged] = candidates;
  if (merged) {
    if (remotePending && remote !== merged.head)
      throw new Error("An unexpected replacement branch is present. Preserve the checkout and review both tips.");
    if (requests.open && requests.open.head === tip && pending.length)
      throw new Error(
        "A replacement recorder PR still includes the original squash-merged head. Review it before retrying.",
      );
    await reconcileMerge(git, pulls, merged, tip, base, history, onPublication);
    tip = git("rev-parse", "HEAD").trim();
    pending = pendingCommits(git, base, tip);
  }
  const deploymentBudget = AbortSignal.timeout(15_000);
  for (const batch of history.batches) {
    if (batch.deployed || deploymentBudget.aborted) continue;
    const revision = await verifyPublication({
      batch,
      git,
      base,
      productionRevision,
      fetcher: deploymentFetch,
      signal: deploymentBudget,
    });
    if (revision) {
      batch.deployed = revision;
      await history.save();
    }
  }
  const deployments = history.batches.map(({ number, head, merge, deployed }) => ({
    number,
    head,
    merge,
    deployed,
    state: deployed ? "publication-verified" : "awaiting-deployment",
  }));
  if (deployments.length) {
    const last = deployments.at(-1);
    await onPublication({
      ...last,
      deployments,
      message: last.deployed
        ? `Recorder PR #${last.number} is verified in production.`
        : `Recorder PR #${last.number} merged. Waiting for verified production deployment and assets.`,
    });
  }
  if (remotePending && history.batches.some((batch) => batch.head === remote)) {
    if (requests.open || pending.length)
      throw new Error(
        "The publishing branch still points to a reconciled squash merge. Preserve the pending data and review the branch.",
      );
    await onPublication({
      state: "recovery-required",
      message:
        "The reconciled squash-merged branch is still on GitHub. Have its owner verify and delete the old ref before the next batch.",
    });
    return true;
  }
  if (remotePending && !pending.includes(remote))
    throw new Error("The remote recorder branch has unexpected commits. Inspect both tips before retrying.");
  assertNoClosedBatch(requests, pending);

  if (!pending.length) {
    if (tip !== base) git("merge", "--ff-only", base);
    return;
  }
  if (requests.open && tip !== remote) {
    const quality = await checkPublication(git, pulls, requests.open, base, readReview);
    if (quality.eligibility === "ci-failed" || quality.eligibility === "ci-unavailable") {
      await onPublication({ ...quality, state: quality.eligibility, message: quality.reason });
      return true;
    }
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
  const open = pulls.ensure(tip, requests.open);
  if (history.observed?.number !== open.number || history.observed.head !== tip) {
    history.observed = { number: open.number, head: tip };
    await history.save();
  }
  const check = () => checkPublication(git, pulls, open, base, readReview, Boolean(autoMerge));
  if (autoMerge && !stagedChanges(git)) {
    const quality = await check();
    if (quality.eligibility === "awaiting-merge-eligibility") {
      await onPublication({ ...open, ...quality, state: quality.eligibility, message: quality.reason });
      try {
        const result = await mergeRecorderPublication({
          pulls,
          open,
          config: autoMerge,
          check,
          onPublication,
          current(evidence) {
            return (
              advertisedRecorderHead(git) === tip &&
              fetchBranch(git, "main") === evidence.base &&
              fetchBranch(git, `refs/pull/${open.number}/merge`) === evidence.synthetic
            );
          },
          validatePayload(evidence) {
            if (
              !isAncestor(git, evidence.base, tip) ||
              git("rev-parse", `${evidence.synthetic}^{tree}`).trim() !==
                git("rev-parse", `${tip}^{tree}`).trim() ||
              !pendingCommits(git, evidence.base, tip).length
            )
              throw new Error("The PR is not an exact generated-only update of current main.");
            const changes = netChanges(git, evidence.base, tip);
            if (!changes.length) throw new Error("The recorder PR has no generated payload.");
            validateGeneratedPayload(git, tip, changes);
          },
        });
        await onPublication({
          ...open,
          ...result,
          state: result.state ?? result.eligibility,
          message: result.message ?? result.reason,
        });
        return true;
      } catch (error) {
        await onPublication({ ...open, state: "recovery-required", message: error.message.split("\n")[0] });
        return true;
      }
    }
    await onPublication({ ...open, ...quality, state: quality.eligibility, message: quality.reason });
    return true;
  }
  const quality = await check();
  await onPublication({
    ...open,
    ...quality,
    state: quality.eligibility,
    message: `Recorder PR #${open.number}. ${quality.reason}`,
  });
  return quality.eligibility === "ci-failed" || quality.eligibility === "ci-unavailable";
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

export async function assertIdleGit(work, exists) {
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

export async function preparePublisher(
  home,
  run,
  exists,
  { mode, onPublication = () => {}, productionRevision, deploymentFetch, autoMerge } = {},
) {
  const pullRequest = recorderPublishingMode(mode) === "pull-request";
  if (autoMerge && (!pullRequest || !productionRevision))
    throw new Error("Automatic recorder merging requires PR mode and an approved production deployment lookup.");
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
  const history = pulls && (await publicationHistory(home, isGeneratedFile));
  const sync = pulls
    ? () =>
        synchronizePullRequest(git, pulls, {
          history,
          onPublication,
          deploymentFetch,
          autoMerge,
          readReview: () => localPublicationJson(home, "publisher-review.json"),
          productionRevision: productionRevision ?? (() => undefined),
        })
    : () => synchronize(git);
  const reportCommit =
    pulls &&
    (() =>
      onPublication({
        state: "committed",
        head: git("rev-parse", "HEAD").trim(),
        message: "Generated assets are committed in the recorder checkout and awaiting push.",
      }));
  const publisher = { work, git, branch, sync, reportCommit };
  assertGeneratedChanges(stagedChanges(git));
  if (
    pullRequest &&
    (git("diff", "--name-only", "--ignore-submodules=none", "-z") ||
      git("ls-files", "--others", "--exclude-standard", "-z"))
  )
    throw new Error("The recorder pull-request checkout has unstaged files. Review them before retrying.");
  if (await sync()) return { ...publisher, paused: true };
  if (commitStaged(git, "Resume interrupted Nupix asset publication", branch)) {
    await reportCommit?.();
    if (await sync()) return { ...publisher, paused: true };
  }
  let snapshot;
  try {
    snapshot = await archiveMatchStats(work);
  } catch (error) {
    console.warn(`Could not update the stats archive: ${error.message.split("\n")[0]}`);
  }
  if (snapshot?.files.length) {
    git("add", "--", ...snapshot.files);
    if (commitStaged(git, "Save Nupix match stats", branch)) {
      await reportCommit?.();
      if (await sync()) return { ...publisher, paused: true };
    }
  }

  return publisher;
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

export async function publishStaged(
  { git, branch, reportCommit, sync = () => synchronize(git) },
  publication,
  progress,
) {
  const pullRequest = branch === recorderBranch;
  if (publication && stagedChanges(git))
    await progress("uploading", {
      match: publication,
      message: pullRequest
        ? `Preparing ${publication.count} clips for the recorder pull request.`
        : `Uploading ${publication.count} clips to Nupix.`,
    });
  if (!commitStaged(git, "Publish synced Nupix replays and highlights", branch)) return false;
  await reportCommit?.();
  if (publication && !pullRequest) await progress("uploading", { pending: publication });
  await sync();
  return true;
}
