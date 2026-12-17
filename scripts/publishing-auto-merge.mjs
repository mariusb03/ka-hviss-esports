import { recorderPolicyJob, requiredJobs } from "./publishing-quality.mjs";
import { publishingRepository, publishingRepositoryId, recorderBranch } from "./publishing-pull-request.mjs";
import { commitId } from "./publishing-recovery.mjs";

const githubActions = 15368;
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const empty = (value) => Array.isArray(value) && value.length === 0;

export function recorderAutoMergeSettings(env) {
  if (env.KA_HVISS_RECORDER_AUTO_MERGE === undefined || env.KA_HVISS_RECORDER_AUTO_MERGE === "0") return;
  if (env.KA_HVISS_RECORDER_AUTO_MERGE !== "1" || env.KA_HVISS_PUBLISH_MODE !== "pull-request")
    throw new Error("Automatic merging requires pull-request mode and KA_HVISS_RECORDER_AUTO_MERGE=1.");
  const actor = Number(env.KA_HVISS_RECORDER_GITHUB_USER_ID);
  const ruleset = Number(env.KA_HVISS_RECORDER_RULESET_ID);
  const destinations = Number(env.KA_HVISS_RECORDER_DESTINATION_RULESET_ID);
  const mainUpdatedAt = env.KA_HVISS_RECORDER_RULESET_UPDATED_AT;
  const destinationUpdatedAt = env.KA_HVISS_RECORDER_DESTINATION_RULESET_UPDATED_AT;
  if (
    ![actor, ruleset, destinations].every(positive) ||
    ruleset === destinations ||
    ![mainUpdatedAt, destinationUpdatedAt].every(
      (value) => typeof value === "string" && Number.isFinite(Date.parse(value)),
    )
  )
    throw new Error(
      "Automatic merging requires the approved recorder ID and exact main and destination ruleset revisions.",
    );
  return { actor, ruleset, destinations, mainUpdatedAt, destinationUpdatedAt };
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
    ruleset.updated_at !== config.mainUpdatedAt ||
    (ruleset.bypass_actors !== undefined && !empty(ruleset.bypass_actors)) ||
    review?.require_code_owner_review !== true ||
    review.required_approving_review_count !== 0 ||
    review.dismiss_stale_reviews_on_push !== true ||
    required?.strict_required_status_checks_policy !== true ||
    !["deletion", "non_fast_forward"].every((type) => active.some((rule) => rule.type === type)) ||
    !Array.isArray(required.required_status_checks) ||
    ![...requiredJobs, recorderPolicyJob].every((name) => {
      const matches = required.required_status_checks.filter((check) => check.context === name);
      return matches.length === 1 && matches[0].integration_id === githubActions;
    })
  )
    throw new Error("The required strict GitHub Actions checks and approved main review rules are not verified.");
  const destinationRule = pulls.ruleset(config.destinations);
  const refs = destinationRule?.conditions?.ref_name;
  if (
    destinationRule?.id !== config.destinations ||
    destinationRule.source !== publishingRepository ||
    destinationRule.enforcement !== "active" ||
    destinationRule.target !== "branch" ||
    destinationRule.updated_at !== config.destinationUpdatedAt ||
    destinationRule.bypass_actors?.some(
      (actor) => actor.actor_type === "User" && actor.actor_id === config.actor,
    ) ||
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
    protection(pulls, config);
    const quality = await check();
    if (quality.eligibility !== "awaiting-merge-eligibility") return { quality };
    if (quality.number !== pull.number || quality.head !== pull.head || quality.base !== pull.base)
      throw new Error("CI evidence no longer matches the expected recorder PR.");
    validatePayload(quality);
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
