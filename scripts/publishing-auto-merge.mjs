import { coveragePolicy } from "./coverage-policy.mjs";
import { publishingRepository, publishingRepositoryId, recorderBranch } from "./publishing-pull-request.mjs";
import { commitId } from "./publishing-recovery.mjs";

const policyCheck = "Recorder publication policy";
const githubActions = 15368;
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const empty = (value) => Array.isArray(value) && value.length === 0;

export function recorderAutoMergeSettings(env) {
  if (env.KA_HVISS_RECORDER_AUTO_MERGE === undefined || env.KA_HVISS_RECORDER_AUTO_MERGE === "0") return;
  if (env.KA_HVISS_RECORDER_AUTO_MERGE !== "1" || env.KA_HVISS_PUBLISH_MODE !== "pull-request")
    throw new Error("Automatic merging requires pull-request mode and KA_HVISS_RECORDER_AUTO_MERGE=1.");
  const actor = Number(env.KA_HVISS_RECORDER_GITHUB_USER_ID);
  const app = Number(env.KA_HVISS_RECORDER_POLICY_APP_ID);
  const ruleset = Number(env.KA_HVISS_RECORDER_RULESET_ID);
  const destinations = Number(env.KA_HVISS_RECORDER_DESTINATION_RULESET_ID);
  if (![actor, app, ruleset, destinations].every(positive) || app === githubActions || ruleset === destinations)
    throw new Error(
      "Automatic merging requires owner-approved recorder, independent App, main and destination ruleset IDs.",
    );
  return { actor, app, ruleset, destinations };
}

function qualityReportsPass(coverage, architecture) {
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

function protection(pulls, config) {
  const repo = pulls.repository();
  if (
    pulls.account()?.id !== config.actor ||
    repo?.id !== publishingRepositoryId ||
    repo.full_name !== publishingRepository ||
    repo.default_branch !== "main" ||
    repo.permissions?.admin !== false ||
    repo.permissions?.maintain !== false ||
    repo.permissions?.push !== true ||
    repo.allow_squash_merge !== true ||
    repo.delete_branch_on_merge !== true
  )
    throw new Error(
      "Verify the recorder account, non-admin repository access, squash merging, and GitHub branch deletion.",
    );
  const active = pulls
    .rules()
    .filter((rule) => rule.ruleset_id === config.ruleset && rule.ruleset_source === publishingRepository);
  const required = active.find((rule) => rule.type === "required_status_checks")?.parameters;
  const review = active.find((rule) => rule.type === "pull_request")?.parameters;
  const ruleset = pulls.ruleset(config.ruleset);
  if (
    ruleset?.id !== config.ruleset ||
    ruleset.source !== publishingRepository ||
    ruleset.enforcement !== "active" ||
    ruleset.target !== "branch" ||
    !Number.isFinite(Date.parse(ruleset.updated_at)) ||
    (ruleset.bypass_actors !== undefined && !empty(ruleset.bypass_actors)) ||
    review?.require_code_owner_review !== true ||
    review.required_approving_review_count !== 0 ||
    review.dismiss_stale_reviews_on_push !== true ||
    required?.strict_required_status_checks_policy !== true ||
    !["deletion", "non_fast_forward"].every((type) => active.some((rule) => rule.type === type)) ||
    !Array.isArray(required.required_status_checks) ||
    !["check", "Dependency audit", "Frontend E2E", policyCheck].every((name) => {
      const matches = required.required_status_checks.filter((check) => check.context === name);
      return (
        matches.length === 1 && matches[0].integration_id === (name === policyCheck ? config.app : githubActions)
      );
    })
  )
    throw new Error("The required strict, App-pinned main protection and code-owner review are not verified.");
  const destinationRule = pulls.ruleset(config.destinations);
  const refs = destinationRule?.conditions?.ref_name;
  if (
    destinationRule?.id !== config.destinations ||
    destinationRule.source !== publishingRepository ||
    destinationRule.enforcement !== "active" ||
    destinationRule.target !== "branch" ||
    !Number.isFinite(Date.parse(destinationRule.updated_at)) ||
    !Array.isArray(refs?.include) ||
    refs.include.length !== 1 ||
    refs.include[0] !== "~ALL" ||
    !Array.isArray(refs.exclude) ||
    refs.exclude.length !== 2 ||
    !["refs/heads/main", `refs/heads/${recorderBranch}`].every((ref) => refs.exclude.includes(ref)) ||
    !Array.isArray(destinationRule.rules) ||
    !destinationRule.rules.some((rule) => rule.type === "update")
  )
    throw new Error("The server-side restriction on alternate merge destinations is not verified.");
  return { main: ruleset.updated_at, destinations: destinationRule.updated_at };
}

function policyEvidence(pulls, config, quality, updatedAt) {
  const { check_runs: checks, total_count: total } = pulls.checks(quality.synthetic, config.app);
  if (!Array.isArray(checks) || total !== checks.length)
    throw new Error("Independent policy results are unavailable or incomplete.");
  const candidates = checks.filter((check) => check.name === policyCheck && check.app?.id === config.app);
  const [check] = candidates;
  if (
    candidates.length !== 1 ||
    check.head_sha !== quality.synthetic ||
    check.status !== "completed" ||
    check.conclusion !== "success" ||
    typeof check.output?.summary !== "string" ||
    check.output.summary.length > 65_000
  )
    throw new Error("The independent recorder policy check has not passed for the exact synthetic merge.");
  let proof;
  try {
    proof = JSON.parse(check.output.summary);
  } catch {
    throw new Error("Independent recorder proof is not valid JSON.");
  }
  const { number, head, base, synthetic, run, attempt, started } = quality;
  const expected = {
    version: 1,
    number,
    head,
    base,
    synthetic,
    run,
    attempt,
    actor: config.actor,
    ruleset: config.ruleset,
    rulesUpdatedAt: updatedAt.main,
    destinationRuleset: config.destinations,
    destinationRulesUpdatedAt: updatedAt.destinations,
    recorderCannotBypassDestinations: true,
    noBypasses: true,
    generatedOnly: true,
    singleRecorderWriter: true,
    developmentReviewProtected: true,
  };
  if (
    !Object.entries(expected).every(([key, value]) => proof?.[key] === value) ||
    !qualityReportsPass(proof.coverage, proof.architecture)
  )
    throw new Error("Independent policy evidence does not match this revision or the report-only quality policy.");
  const { artifacts, total_count: count } = pulls.artifacts(run);
  if (!Array.isArray(artifacts) || count !== artifacts.length)
    throw new Error("Quality report artifact metadata is incomplete.");
  const reports = artifacts.filter((artifact) => artifact.name === "quality-reports");
  const [report] = reports;
  if (
    reports.length !== 1 ||
    !positive(report.id) ||
    report.id !== proof.artifact?.id ||
    report.expired !== false ||
    report.workflow_run?.id !== run ||
    report.workflow_run.repository_id !== publishingRepositoryId ||
    report.workflow_run.head_repository_id !== publishingRepositoryId ||
    report.workflow_run.head_branch !== recorderBranch ||
    ![head, synthetic].includes(report.workflow_run.head_sha) ||
    !/^sha256:[a-f0-9]{64}$/.test(report.digest ?? "") ||
    report.digest !== proof.artifact.digest ||
    !Number.isFinite(Date.parse(started)) ||
    !(Date.parse(report.created_at) >= Date.parse(started))
  )
    throw new Error("The policy evidence is not tied to the current quality report artifact.");
}

export async function mergeRecorderPublication({
  pulls,
  open,
  config,
  check,
  validatePayload,
  current,
  onPublication,
}) {
  async function verified() {
    const pull = pulls.detail(open.number);
    if (
      pull.state !== "open" ||
      pull.head !== open.head ||
      pull.author !== config.actor ||
      pull.mergeable !== true ||
      typeof pull.draft !== "boolean" ||
      typeof pull.nodeId !== "string" ||
      !/^[a-zA-Z0-9_+/=-]{8,128}$/.test(pull.nodeId)
    )
      throw new Error("The original recorder-owned PR and its mergeability could not be verified.");
    const updatedAt = protection(pulls, config);
    const quality = await check();
    if (quality.eligibility !== "awaiting-merge-eligibility") return { quality };
    if (quality.number !== pull.number || quality.head !== pull.head || quality.base !== pull.base)
      throw new Error("CI evidence no longer matches the expected recorder PR.");
    validatePayload(quality);
    policyEvidence(pulls, config, quality, updatedAt);
    const review = pulls.reviewState(pull.number);
    if (
      review?.id !== pull.nodeId ||
      review.headRefOid !== pull.head ||
      review.baseRefOid !== quality.base ||
      review.isDraft !== pull.draft ||
      ![null, "APPROVED"].includes(review.reviewDecision) ||
      !(pull.draft ? ["DRAFT", "CLEAN"].includes(review.mergeStateStatus) : review.mergeStateStatus === "CLEAN")
    )
      throw new Error("GitHub reports changed revision, blocking review, or an unready merge state.");
    return { pull, quality };
  }

  const first = await verified();
  if (!first.pull) return first.quality;
  function samePull(expected, quality) {
    const latest = pulls.detail(expected.number);
    return (
      latest.state === "open" &&
      latest.author === expected.author &&
      latest.nodeId === expected.nodeId &&
      latest.draft === expected.draft &&
      latest.head === expected.head &&
      latest.base === quality.base &&
      latest.mergeable === true
    );
  }
  if (first.pull.draft) {
    if (!current(first.quality) || !samePull(first.pull, first.quality))
      throw new Error("Recorder refs or PR changed before marking the draft ready.");
    pulls.markReady(first.pull.nodeId);
  }
  const final = await verified();
  if (!final.pull) return final.quality;
  if (
    final.pull.draft ||
    !["base", "synthetic", "run", "attempt"].every((key) => final.quality[key] === first.quality[key])
  )
    throw new Error("The recorder PR is still a draft or its verified revision changed.");
  const { number, head } = final.pull;
  await onPublication({
    state: "merging",
    number,
    head,
    message: `Squash merging recorder PR #${number} under the machine policy.`,
  });
  if (!current(final.quality) || !samePull(final.pull, final.quality))
    throw new Error("Recorder refs changed before the guarded merge or the PR no longer matches.");
  const merged = pulls.squash(number, head);
  if (merged?.merged !== true || !commitId(merged.sha))
    throw new Error(
      "GitHub did not confirm the guarded recorder merge. Recheck the PR and preserve the prepared batch.",
    );
  return {
    state: "merge-accepted",
    number,
    head,
    merge: merged.sha,
    message: `GitHub merged recorder PR #${number}. Waiting to reconcile main and verify production.`,
  };
}
