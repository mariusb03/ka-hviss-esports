import { execFileSync } from "node:child_process";
import { access } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { assertCheckout, assertIdleGit, isGeneratedFile } from "./replay-publisher.mjs";
import { publishingRepository, recorderBranch } from "./publishing-pull-request.mjs";
import { localPublicationJson, publicationHistory } from "./publishing-recovery.mjs";
import { vercelProductionLookup } from "./publishing-vercel.mjs";
import { recorderAutoMergeSettings } from "./publishing-auto-merge.mjs";

export async function recorderPreflight({
  home,
  run,
  exists,
  nodeVersion,
  online,
  productionLookup,
  publishingEnv = {},
}) {
  const checks = { node24: Number(nodeVersion.split(".")[0]) >= 24 ? "verified" : "requires-node-24" };
  try {
    checks.automaticMerge = recorderAutoMergeSettings(publishingEnv)
      ? "configured-server-policy-unverified"
      : "disabled";
  } catch {
    checks.automaticMerge = "configuration-invalid";
  }
  for (const command of ["git", "gh", "python"]) {
    try {
      run(command, ["--version"]);
      checks[command] = "verified";
    } catch (error) {
      checks[command] = error.code === "ENOENT" ? "missing" : "unverified";
    }
  }
  checks.github = "unverified";
  if (online && checks.gh === "verified") {
    try {
      run("gh", ["auth", "status", "--hostname", "github.com"]);
      const repo = JSON.parse(
        run("gh", [
          "api",
          "--hostname",
          "github.com",
          `repos/${publishingRepository}`,
          "--jq",
          "{full_name, permissions}",
        ]),
      );
      if (repo.full_name === publishingRepository && repo.permissions?.push === true) {
        run("gh", [
          "api",
          "--hostname",
          "github.com",
          `repos/${publishingRepository}/actions/workflows/quality.yml`,
          "--jq",
          ".id",
        ]);
        checks.github = "repo-reports-push-role-and-actions-read-verified";
      } else checks.github = "repository-write-unverified";
    } catch {
      checks.github = "authentication-or-access-unverified";
    }
  }
  checks.deployment = !productionLookup
    ? "configuration-missing-or-invalid"
    : online
      ? (await productionLookup())
        ? "production-identity-verified"
        : "production-identity-unavailable"
      : "configured-access-unverified";
  checks.steam = "owner-check-on-recorder";
  if (!home) return { ...checks, recorder: "recorder-home-unavailable" };
  checks.runtime =
    (await exists(join(home, "runtime", "scripts", "steam-sync.mjs"))) &&
    (await exists(join(home, "runtime", "scripts", "publishing-vercel.mjs")))
      ? "files-present"
      : "missing-or-outdated";
  checks.steamHelper = (await exists(join(home, "boiler-1.7.0", "bin", "boiler-writter.exe")))
    ? "file-present"
    : "missing";
  try {
    const capture = await localPublicationJson(join(home, "capture"), "settings.json");
    checks.capture =
      typeof capture?.csdm === "string" &&
      typeof capture?.ffmpeg === "string" &&
      isAbsolute(capture.csdm) &&
      isAbsolute(capture.ffmpeg) &&
      (await exists(capture.csdm)) &&
      (await exists(capture.ffmpeg)) &&
      (await exists(join(dirname(capture.ffmpeg), "ffprobe.exe")))
        ? "csdm-ffmpeg-and-ffprobe-files-present"
        : "missing-or-incomplete";
  } catch {
    checks.capture = "unverified";
  }
  for (const [name, branch] of [
    ["publisher", "main"],
    ["publisher-pr", recorderBranch],
  ]) {
    const work = join(home, name);
    if (!(await exists(work))) {
      checks[name] = "absent";
      continue;
    }
    const git = (...args) => run("git", args, { cwd: work });
    try {
      await assertIdleGit(work, exists);
    } catch {
      checks[name] = "git-operation-in-progress";
      continue;
    }
    try {
      if (!(await exists(join(work, ".git")))) throw new Error("Missing checkout metadata.");
      assertCheckout(git, branch);
      const pending = git("rev-list", "--count", "refs/remotes/origin/main..HEAD").trim();
      const dirty = Boolean(git("status", "--porcelain", "--untracked-files=all", "-z"));
      checks[name] = { commitsAheadOfLocalMain: Number(pending), workingChanges: dirty };
    } catch {
      checks[name] = "checkout-or-tracking-ref-unverified";
    }
  }
  try {
    const history = await publicationHistory(home, isGeneratedFile);
    checks.pendingDeployments = history.batches.filter((batch) => !batch.deployed).length;
    checks.pendingPullRequest =
      history.observed &&
      !history.batches.some(
        (batch) => batch.number === history.observed.number && batch.head === history.observed.head,
      )
        ? history.observed.number
        : null;
  } catch {
    checks.pendingPublications = "unverified";
  }
  return checks;
}

if (import.meta.main) {
  const env = process.env;
  const productionLookup = vercelProductionLookup(env);
  delete env.KA_HVISS_VERCEL_TOKEN;
  const accessEnv = { ...env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1" };
  const report = await recorderPreflight({
    home: env.LOCALAPPDATA && join(env.LOCALAPPDATA, "KaHvissReplaySync"),
    nodeVersion: process.versions.node,
    online: process.argv.includes("--online"),
    productionLookup,
    publishingEnv: env,
    run: (command, args, options) =>
      execFileSync(command, args, {
        windowsHide: true,
        timeout: 8000,
        stdio: "pipe",
        encoding: "utf8",
        env: accessEnv,
        ...options,
      }),
    exists: (path) =>
      access(path).then(
        () => true,
        () => false,
      ),
  });
  console.log(JSON.stringify(report, null, 2));
}
