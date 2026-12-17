import { publishingRepository, recorderBranch } from "./publishing-pull-request.mjs";

export const requiredJobs = ["check", "Dependency audit", "Frontend E2E"];
export const recorderPolicyJob = "Recorder publication policy";
export const recorderPolicyStep = "Recorder-generated payload and quality verified";
const positiveInteger = (value) => Number.isSafeInteger(value) && value > 0;

function exactRuns(pulls, pull, synthetic) {
  const { workflow_runs: runs } = pulls.qualityRuns();
  if (!Array.isArray(runs)) throw new Error("Quality workflow data is unavailable.");
  return runs.filter(
    (run) =>
      run?.path?.split("@")[0] === ".github/workflows/quality.yml" &&
      run.event === "pull_request" &&
      run.repository?.full_name === publishingRepository &&
      run.head_repository?.full_name === publishingRepository &&
      run.head_branch === recorderBranch &&
      [synthetic, pull.head].includes(run.head_sha) &&
      run.display_title === `Quality checks PR ${pull.number} ${synthetic}` &&
      Array.isArray(run.pull_requests) &&
      (!run.pull_requests.length ||
        (run.pull_requests.length === 1 &&
          run.pull_requests[0].number === pull.number &&
          run.pull_requests[0].head?.ref === recorderBranch &&
          run.pull_requests[0].head?.sha === pull.head &&
          run.pull_requests[0].base?.ref === "main")),
  );
}

export async function publishingEligibility({
  pull,
  base,
  synthetic,
  pulls,
  readReview,
  current,
  machine = false,
}) {
  const revision = { number: pull.number, head: pull.head, base };
  const result = (eligibility, reason, evidence = {}) => ({ ...revision, eligibility, reason, ...evidence });
  if (!synthetic) return result("ci-pending", "GitHub has no test merge for the current head and base.");
  try {
    const relevant = exactRuns(pulls, pull, synthetic);
    if (!relevant.length) return result("ci-pending", "Required checks have no run for the current revision.");
    const [run] = relevant;
    if (relevant.length !== 1 || !positiveInteger(run.id) || !positiveInteger(run.run_attempt))
      return result("ci-unavailable", "The current quality workflow run is ambiguous.");
    const evidence = { run: run.id, attempt: run.run_attempt, synthetic };
    if (run.status !== "completed") return result("ci-pending", "Required checks are still running.", evidence);
    if (run.conclusion !== "success")
      return result(
        "ci-failed",
        "The quality workflow failed or was cancelled. Review the run before retrying.",
        evidence,
      );
    const { jobs } = pulls.qualityJobs(run.id, run.run_attempt);
    if (!Array.isArray(jobs)) return result("ci-unavailable", "Required jobs could not be verified.", evidence);
    for (const name of machine ? [...requiredJobs, recorderPolicyJob] : requiredJobs) {
      const matched = jobs.filter((job) => job?.name === name);
      if (
        matched.length !== 1 ||
        matched[0].run_id !== run.id ||
        ![synthetic, pull.head].includes(matched[0].head_sha)
      )
        return result("ci-unavailable", `Required job ${name} is missing or ambiguous.`, evidence);
      if (matched[0].status !== "completed")
        return result("ci-pending", `Required job ${name} is still running.`, evidence);
      if (matched[0].conclusion !== "success")
        return result("ci-failed", `Required job ${name} did not pass.`, evidence);
      if (name === recorderPolicyJob) {
        const steps = matched[0].steps?.filter((step) => step.name === recorderPolicyStep);
        if (steps?.length !== 1 || steps[0].status !== "completed" || steps[0].conclusion !== "success")
          return result("ci-failed", "The recorder-specific content and report checks did not pass.", evidence);
      }
    }
    const review = machine ? undefined : await readReview();
    const refsMatch = await current();
    const latest = exactRuns(pulls, pull, synthetic);
    if (
      !refsMatch ||
      latest.length !== 1 ||
      latest[0].id !== evidence.run ||
      latest[0].run_attempt !== evidence.attempt ||
      latest[0].status !== "completed" ||
      latest[0].conclusion !== "success"
    )
      return result("ci-pending", "The PR revision or workflow attempt changed. Recheck before merging.");
    if (machine)
      return result(
        "awaiting-merge-eligibility",
        "Exact-revision CI and recorder policy passed. Verifying the merge conditions.",
        evidence,
      );
    if (pull.draft === true)
      return result("draft", "Required checks passed. The draft awaits independent review.", evidence);
    if (
      pull.draft !== false ||
      review?.approved !== true ||
      !Object.entries({ ...revision, ...evidence }).every(([key, value]) => review[key] === value)
    )
      return result(
        "review-required",
        "Review the PR and its report-only quality artifacts for this exact revision.",
        evidence,
      );
    return result(
      "ready-for-merge",
      "Review evidence and required checks match. An authorized operator can merge.",
      evidence,
    );
  } catch {
    return result("ci-unavailable", "Could not verify the current quality checks and review evidence.");
  }
}
